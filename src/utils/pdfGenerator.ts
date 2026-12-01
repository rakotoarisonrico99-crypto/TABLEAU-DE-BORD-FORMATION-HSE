import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { TrainingReport } from '../types/report';
import { buildAttendanceSummary, calculateEvaluationStats } from './calculations';
import {
  buildReportFileBaseName,
  getParticipantAttendanceCounts,
  getParticipantAttendanceValue,
  normalizePresenceLabel,
  resolveEffectiveAttendanceColumns,
} from './dateHelper';
import { getCourseEvaluationRule } from './evaluationHelper';
import { CRITERIA_DEFINITIONS } from './excelParser';
import { resolveSatisfactionRowDisplayName } from './satisfactionSync';
import { parseObjectiveItems } from './syllabusHelper';

export interface GeneratedPdfResult {
  fileName: string;
  pageCount: number;
}

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

interface DrawFillOp {
  xMm: number;
  yMm: number;
  wMm: number;
  hMm: number;
  rxMm: number;
  color: RgbColor;
  tableId?: number;
  isThead?: boolean;
}

interface DrawBorderLineOp {
  x1Mm: number;
  y1Mm: number;
  x2Mm: number;
  y2Mm: number;
  widthMm: number;
  color: RgbColor;
  tableId?: number;
  isThead?: boolean;
}

interface DrawRoundedBorderOp {
  xMm: number;
  yMm: number;
  wMm: number;
  hMm: number;
  rxMm: number;
  widthMm: number;
  color: RgbColor;
}

interface DrawImageOp {
  dataUrl: string;
  format: 'PNG' | 'JPEG';
  xMm: number;
  yMm: number;
  wMm: number;
  hMm: number;
}

interface DrawTextOp {
  text: string;
  xMm: number;
  rightMm: number;
  baselineMm: number;
  topMm: number;
  bottomMm: number;
  fontSizePt: number;
  fontFamily: 'helvetica' | 'courier';
  fontStyle: 'normal' | 'bold' | 'italic' | 'bolditalic';
  color: RgbColor;
  textAlign: 'left' | 'center' | 'right' | 'justify';
  allowAutoAlign: boolean;
  tableId?: number;
  isThead?: boolean;
}

interface TableMeta {
  id: number;
  theadTopMm: number;
  theadBottomMm: number;
  tableBottomMm: number;
}

interface AtomicInterval {
  topMm: number;
  bottomMm: number;
}

interface PageSlice {
  topMm: number;
  bottomMm: number;
  padTopMm: number;
  repeatTable?: TableMeta;
}

interface SimpleRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;

const WIN_ANSI_EXTENDED = new Set<number>([
  0x20ac, // €
  0x201a, // ‚
  0x0192, // ƒ
  0x201e, // „
  0x2026, // …
  0x2020, // †
  0x2021, // ‡
  0x02c6, // ˆ
  0x2030, // ‰
  0x0160, // Š
  0x2039, // ‹
  0x0152, // Œ
  0x017d, // Ž
  0x2018, // ‘
  0x2019, // ’
  0x201c, // “
  0x201d, // ”
  0x2022, // •
  0x2013, // –
  0x2014, // —
  0x02dc, // ˜
  0x2122, // ™
  0x0161, // š
  0x203a, // ›
  0x0153, // œ
  0x017e, // ž
  0x0178, // Ÿ
]);

/**
 * Normalizes text into clean Windows-1252 / WinAnsi characters so standard PDF fonts
 * render all French accents and punctuation crisply as selectable/editable vector text.
 */
export function sanitizePdfText(raw?: string | number | null): string {
  if (raw === undefined || raw === null) return '';
  const pre = String(raw)
    .replace(/[\u00A0\u202F\u2009\u2007]/g, ' ')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/↔/g, '<->')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/≠/g, '!=');

  let out = '';
  for (const ch of pre) {
    const code = ch.codePointAt(0) ?? 32;
    if (
      code === 9 ||
      code === 10 ||
      (code >= 32 && code <= 126) ||
      (code >= 160 && code <= 255) ||
      WIN_ANSI_EXTENDED.has(code)
    ) {
      out += ch;
    } else if (code > 255) {
      out += ' ';
    }
  }
  return out.replace(/[ \t]+\n/g, '\n');
}

function parseCssColor(raw?: string | null): RgbColor | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed === 'transparent' || trimmed === 'none') return null;

  const rgbaMatch = trimmed.match(
    /^rgba?\(\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)(?:\s*[,/]\s*(\d+(?:\.\d+)?%?))?\s*\)$/
  );
  if (!rgbaMatch) return null;

  const rRaw = parseFloat(rgbaMatch[1]);
  const gRaw = parseFloat(rgbaMatch[2]);
  const bRaw = parseFloat(rgbaMatch[3]);
  let a = 1;
  if (rgbaMatch[4] !== undefined) {
    a = rgbaMatch[4].endsWith('%')
      ? parseFloat(rgbaMatch[4]) / 100
      : parseFloat(rgbaMatch[4]);
  }

  if (isNaN(rRaw) || isNaN(gRaw) || isNaN(bRaw) || isNaN(a) || a <= 0.005) {
    return null;
  }

  const clampedA = Math.min(1, Math.max(0, a));
  return {
    r: Math.round(rRaw * clampedA + 255 * (1 - clampedA)),
    g: Math.round(gRaw * clampedA + 255 * (1 - clampedA)),
    b: Math.round(bRaw * clampedA + 255 * (1 - clampedA)),
  };
}

function isElementHidden(el: HTMLElement | null, root: HTMLElement): boolean {
  let cur: HTMLElement | null = el;
  while (cur && cur !== root.parentElement) {
    const cs = window.getComputedStyle(cur);
    if (
      cs.display === 'none' ||
      cs.visibility === 'hidden' ||
      parseFloat(cs.opacity || '1') <= 0.01
    ) {
      return true;
    }
    cur = cur.parentElement;
  }
  return false;
}

function intersectRects(a: SimpleRect, b: SimpleRect): SimpleRect {
  const left = Math.max(a.left, b.left);
  const top = Math.max(a.top, b.top);
  const right = Math.min(a.right, b.right);
  const bottom = Math.min(a.bottom, b.bottom);
  return {
    left,
    top,
    right,
    bottom,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
  };
}

function domRectToSimple(r: DOMRect): SimpleRect {
  return {
    left: r.left,
    top: r.top,
    right: r.right,
    bottom: r.bottom,
    width: r.width,
    height: r.height,
  };
}

async function loadAnonymousImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('/')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function imageElementToInlineDataUrl(
  imgEl: HTMLImageElement,
  cache: Map<string, string | null>
): Promise<string | null> {
  const src = imgEl.currentSrc || imgEl.src;
  if (!src) return null;
  if (src.startsWith('data:')) return src;
  if (cache.has(src)) return cache.get(src) ?? null;

  if (!imgEl.complete) {
    await new Promise<void>((resolve) => {
      imgEl.addEventListener('load', () => resolve(), { once: true });
      imgEl.addEventListener('error', () => resolve(), { once: true });
      setTimeout(resolve, 3500);
    });
  }

  const natW = imgEl.naturalWidth;
  const natH = imgEl.naturalHeight;
  if (!natW || !natH) {
    cache.set(src, null);
    return null;
  }

  const isPng = src.toLowerCase().includes('.png');
  const maxDim = 1800;
  const ratio = Math.min(1, maxDim / Math.max(natW, natH));
  const w = Math.max(1, Math.round(natW * ratio));
  const h = Math.max(1, Math.round(natH * ratio));

  const tryEncode = (source: HTMLImageElement): string | null => {
    try {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (!ctx) return null;
      if (!isPng) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
      }
      ctx.drawImage(source, 0, 0, w, h);
      return c.toDataURL(isPng ? 'image/png' : 'image/jpeg', 0.92);
    } catch {
      return null;
    }
  };

  let dataUrl = tryEncode(imgEl);
  if (!dataUrl) {
    const anonImg = await loadAnonymousImage(src);
    if (anonImg) {
      dataUrl = tryEncode(anonImg);
    }
  }
  if (!dataUrl && typeof fetch === 'function') {
    try {
      const resp = await fetch(src, { mode: 'cors' });
      if (resp.ok) {
        const blob = await resp.blob();
        dataUrl = await new Promise<string | null>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () =>
            resolve(typeof reader.result === 'string' ? reader.result : null);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(blob);
        });
      }
    } catch {
      // Ignore CORS fetch error
    }
  }

  cache.set(src, dataUrl);
  return dataUrl;
}

function collectAllDocumentCss(): string {
  let css = '';
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const rules = sheet.cssRules;
      for (const rule of Array.from(rules)) {
        css += rule.cssText + '\n';
      }
    } catch {
      // Skip cross-origin stylesheets if inaccessible
    }
  }

  // Remove external @import and non-data @font-face rules so SVG image loading never blocks
  css = css
    .replace(/@import\s+[^;]+;/g, '')
    .replace(/@font-face\s*\{[^}]*url\(\s*['"]?(?!data:)[^)]+\)[^}]*\}/gi, '');

  const rootCs = window.getComputedStyle(document.documentElement);
  let customVars = '@layer theme {\n  :root, .pdf-svg-root, .pdf-export-sheet {\n';
  for (let i = 0; i < rootCs.length; i++) {
    const prop = rootCs[i];
    if (prop.startsWith('--')) {
      customVars += `    ${prop}: ${rootCs.getPropertyValue(prop)};\n`;
    }
  }
  customVars += '  }\n}\n';

  // Ensure Tailwind v4 @property default variables are defined inside @layer properties
  const twDefaults = `
@layer properties {
  *, ::before, ::after {
    --tw-border-style: solid;
    --tw-space-y-reverse: 0;
    --tw-divide-y-reverse: 0;
    --tw-shadow: 0 0 #0000;
    --tw-inset-shadow: 0 0 #0000;
    --tw-ring-shadow: 0 0 #0000;
    --tw-inset-ring-shadow: 0 0 #0000;
    --tw-ring-offset-shadow: 0 0 #0000;
  }
}
`;

  const rawCombined = (customVars + twDefaults + css).replace(/\]\]>/g, ']]&gt;');
  let sanitized = '';
  for (let i = 0; i < rawCombined.length; i++) {
    const code = rawCombined.charCodeAt(i);
    if (
      code === 9 ||
      code === 10 ||
      code === 13 ||
      code >= 32
    ) {
      sanitized += rawCombined[i];
    }
  }
  return sanitized;
}

async function extractDomImageOp(
  imgEl: HTMLImageElement,
  sectionEl: HTMLElement,
  sectionRect: DOMRect,
  scale: number,
  offsetX: number
): Promise<DrawImageOp | null> {
  if (isElementHidden(imgEl, sectionEl)) return null;

  if (!imgEl.complete) {
    await new Promise<void>((resolve) => {
      imgEl.addEventListener('load', () => resolve(), { once: true });
      imgEl.addEventListener('error', () => resolve(), { once: true });
      setTimeout(resolve, 3500);
    });
  }

  const natW = imgEl.naturalWidth;
  const natH = imgEl.naturalHeight;
  if (!natW || !natH) return null;

  const boxRect = domRectToSimple(imgEl.getBoundingClientRect());
  if (boxRect.width < 1 || boxRect.height < 1) return null;

  const cs = window.getComputedStyle(imgEl);
  const objectFit = cs.objectFit || 'fill';
  const natRatio = natW / natH;
  const boxRatio = boxRect.width / boxRect.height;

  let paintedRect: SimpleRect = { ...boxRect };
  if (
    objectFit === 'contain' ||
    (objectFit === 'scale-down' && (natW > boxRect.width || natH > boxRect.height))
  ) {
    if (natRatio > boxRatio) {
      const h = boxRect.width / natRatio;
      const top = boxRect.top + (boxRect.height - h) / 2;
      paintedRect = {
        left: boxRect.left,
        top,
        right: boxRect.right,
        bottom: top + h,
        width: boxRect.width,
        height: h,
      };
    } else {
      const w = boxRect.height * natRatio;
      const left = boxRect.left + (boxRect.width - w) / 2;
      paintedRect = {
        left,
        top: boxRect.top,
        right: left + w,
        bottom: boxRect.bottom,
        width: w,
        height: boxRect.height,
      };
    }
  } else if (objectFit === 'cover') {
    if (natRatio > boxRatio) {
      const w = boxRect.height * natRatio;
      const left = boxRect.left - (w - boxRect.width) / 2;
      paintedRect = {
        left,
        top: boxRect.top,
        right: left + w,
        bottom: boxRect.bottom,
        width: w,
        height: boxRect.height,
      };
    } else {
      const h = boxRect.width / natRatio;
      const top = boxRect.top - (h - boxRect.height) / 2;
      paintedRect = {
        left: boxRect.left,
        top,
        right: boxRect.right,
        bottom: top + h,
        width: boxRect.width,
        height: h,
      };
    }
  }

  let visibleRect = intersectRects(paintedRect, boxRect);
  let ancestor: HTMLElement | null = imgEl.parentElement;
  while (ancestor && ancestor !== sectionEl.parentElement) {
    const acs = window.getComputedStyle(ancestor);
    if (
      acs.overflow === 'hidden' ||
      acs.overflow === 'clip' ||
      acs.overflowX === 'hidden' ||
      acs.overflowY === 'hidden'
    ) {
      visibleRect = intersectRects(
        visibleRect,
        domRectToSimple(ancestor.getBoundingClientRect())
      );
    }
    ancestor = ancestor.parentElement;
  }

  if (visibleRect.width < 1 || visibleRect.height < 1) return null;

  const sx = Math.max(0, ((visibleRect.left - paintedRect.left) / paintedRect.width) * natW);
  const sy = Math.max(0, ((visibleRect.top - paintedRect.top) / paintedRect.height) * natH);
  const sw = Math.min(natW - sx, (visibleRect.width / paintedRect.width) * natW);
  const sh = Math.min(natH - sy, (visibleRect.height / paintedRect.height) * natH);
  if (sw < 1 || sh < 1) return null;

  const isPng =
    imgEl.src.toLowerCase().includes('.png') ||
    imgEl.src.startsWith('data:image/png');
  const format: 'PNG' | 'JPEG' = isPng ? 'PNG' : 'JPEG';

  const dpiBoost = 2.5;
  const cw = Math.min(1800, Math.max(1, Math.round(visibleRect.width * dpiBoost)));
  const ch = Math.min(1800, Math.max(1, Math.round(visibleRect.height * dpiBoost)));

  const renderToDataUrl = (sourceImg: HTMLImageElement): string | null => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      if (!isPng) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, cw, ch);
      }
      ctx.drawImage(sourceImg, sx, sy, sw, sh, 0, 0, cw, ch);
      return canvas.toDataURL(isPng ? 'image/png' : 'image/jpeg', 0.92);
    } catch {
      return null;
    }
  };

  let dataUrl = renderToDataUrl(imgEl);
  if (!dataUrl && imgEl.src) {
    const corsImg = await loadAnonymousImage(imgEl.src);
    if (corsImg) {
      dataUrl = renderToDataUrl(corsImg);
    }
  }
  if (!dataUrl) return null;

  return {
    dataUrl,
    format,
    xMm: offsetX + (visibleRect.left - sectionRect.left) * scale,
    yMm: (visibleRect.top - sectionRect.top) * scale,
    wMm: visibleRect.width * scale,
    hMm: visibleRect.height * scale,
  };
}

function getFontMetadata(el: HTMLElement, scale: number) {
  const cs = window.getComputedStyle(el);
  const fontSizePx = parseFloat(cs.fontSize) || 12;
  const fontSizePt = fontSizePx * scale * (72 / 25.4);
  const fam = (cs.fontFamily || '').toLowerCase();
  const isMono =
    fam.includes('monospace') ||
    fam.includes('courier') ||
    fam.includes('consolas') ||
    fam.includes('menlo') ||
    fam.includes('monaco');
  const fontFamily: 'helvetica' | 'courier' = isMono ? 'courier' : 'helvetica';

  const weightNum = parseInt(cs.fontWeight, 10);
  const isBold = !isNaN(weightNum)
    ? weightNum >= 600
    : cs.fontWeight === 'bold' || cs.fontWeight === 'bolder';
  const isItalic = cs.fontStyle === 'italic' || cs.fontStyle === 'oblique';
  const fontStyle: 'normal' | 'bold' | 'italic' | 'bolditalic' =
    isBold && isItalic
      ? 'bolditalic'
      : isBold
      ? 'bold'
      : isItalic
      ? 'italic'
      : 'normal';

  const color = parseCssColor(cs.color) || { r: 15, g: 23, b: 42 };
  const textTransform = cs.textTransform || 'none';
  const whiteSpace = cs.whiteSpace || 'normal';

  return {
    cs,
    fontSizePx,
    fontSizePt,
    fontFamily,
    fontStyle,
    color,
    textTransform,
    whiteSpace,
  };
}

function applyCssTextTransform(text: string, transform: string): string {
  if (transform === 'uppercase') return text.toUpperCase();
  if (transform === 'lowercase') return text.toLowerCase();
  return text;
}

function getBlockAlign(el: HTMLElement): 'left' | 'center' | 'right' | 'justify' {
  let cur: HTMLElement | null = el;
  while (cur) {
    const cs = window.getComputedStyle(cur);
    const display = cs.display;
    if (
      display === 'block' ||
      display === 'flex' ||
      display === 'grid' ||
      display === 'table-cell' ||
      display === 'list-item'
    ) {
      const ta = cs.textAlign;
      if (ta === 'center' || ta === '-webkit-center') return 'center';
      if (ta === 'right' || ta === 'end' || ta === '-webkit-right') return 'right';
      if (ta === 'justify') return 'justify';
      return 'left';
    }
    cur = cur.parentElement;
  }
  return 'left';
}

function getEnclosingTableInfo(
  el: HTMLElement | null,
  tableMap: Map<HTMLTableElement, number>
): { tableId?: number; isThead?: boolean } {
  let cur: HTMLElement | null = el;
  let isThead = false;
  while (cur) {
    if (cur.tagName === 'THEAD') {
      isThead = true;
    }
    if (cur.tagName === 'TABLE') {
      const id = tableMap.get(cur as HTMLTableElement);
      return { tableId: id, isThead };
    }
    cur = cur.parentElement;
  }
  return {};
}

function computeBaselineMm(
  rectTopPx: number,
  rectHeightPx: number,
  fontSizePx: number,
  sectionTopPx: number,
  scale: number
): number {
  const halfLeading = Math.max(0, (rectHeightPx - fontSizePx) / 2);
  const baselinePx = rectTopPx - sectionTopPx + halfLeading + fontSizePx * 0.79;
  return baselinePx * scale;
}

function drawTextRun(
  doc: jsPDF,
  t: DrawTextOp,
  shiftedBaselineMm: number,
  options?: { invisible?: boolean; neighborLeftMm?: number }
) {
  doc.setFont(t.fontFamily, t.fontStyle);
  doc.setFontSize(t.fontSizePt);
  doc.setTextColor(t.color.r, t.color.g, t.color.b);

  const domWidthMm = Math.max(0.2, t.rightMm - t.xMm);
  const pdfWidthMm = Math.max(0.05, doc.getTextWidth(t.text));
  const renderingMode = options?.invisible ? 'invisible' : 'fill';

  if (t.allowAutoAlign && t.textAlign === 'center') {
    const centerMm = (t.xMm + t.rightMm) / 2;
    const hScale =
      t.text.length >= 3
        ? Math.max(0.84, Math.min(1.12, domWidthMm / pdfWidthMm))
        : 1;
    doc.text(t.text, centerMm, shiftedBaselineMm, {
      align: 'center',
      horizontalScale: hScale,
      renderingMode,
    });
    return;
  }

  if (t.allowAutoAlign && t.textAlign === 'right') {
    const hScale =
      t.text.length >= 3
        ? Math.max(0.84, Math.min(1.12, domWidthMm / pdfWidthMm))
        : 1;
    doc.text(t.text, t.rightMm, shiftedBaselineMm, {
      align: 'right',
      horizontalScale: hScale,
      renderingMode,
    });
    return;
  }

  let hScale = 1;
  if (typeof options?.neighborLeftMm === 'number' && options.neighborLeftMm > t.xMm) {
    const maxAllowed = Math.max(0.5, options.neighborLeftMm - t.xMm - 0.35);
    const desired = domWidthMm / pdfWidthMm;
    hScale = Math.max(0.82, Math.min(1.14, Math.min(desired, maxAllowed / pdfWidthMm)));
  } else if (t.text.length >= 3) {
    hScale = Math.max(0.84, Math.min(1.15, domWidthMm / pdfWidthMm));
  }

  doc.text(t.text, t.xMm, shiftedBaselineMm, {
    align: 'left',
    horizontalScale: hScale,
    renderingMode,
  });
}

/**
 * Renders a cloned <section className="pdf-page"> via Chromium's SVG <foreignObject>
 * at ~257 DPI so the visual output is 100% pixel-identical to "Aperçu officiel & PDF".
 */
async function renderSectionViaForeignObject(
  sectionEl: HTMLElement,
  widthPx: number,
  heightPx: number,
  cssText: string,
  imgDataUrlCache: Map<string, string | null>
): Promise<HTMLCanvasElement | null> {
  if (typeof XMLSerializer === 'undefined') return null;

  try {
    const origImgs = Array.from(sectionEl.querySelectorAll('img'));
    const origSvgs = Array.from(sectionEl.querySelectorAll('svg'));
    const clonedSection = sectionEl.cloneNode(true) as HTMLElement;
    clonedSection.style.width = `${widthPx}px`;
    clonedSection.style.minHeight = `${heightPx}px`;
    clonedSection.style.margin = '0';
    clonedSection.style.boxSizing = 'border-box';

    const clonedImgs = Array.from(clonedSection.querySelectorAll('img'));
    const clonedSvgs = Array.from(clonedSection.querySelectorAll('svg'));

    origSvgs.forEach((origSvg, idx) => {
      const clonedSvg = clonedSvgs[idx];
      if (!clonedSvg) return;
      const svgRect = origSvg.getBoundingClientRect();
      if (svgRect.width > 0 && svgRect.height > 0) {
        const wAttr = clonedSvg.getAttribute('width') || '';
        const hAttr = clonedSvg.getAttribute('height') || '';
        if (!wAttr || wAttr.includes('%')) {
          clonedSvg.setAttribute('width', String(Math.round(svgRect.width)));
        }
        if (!hAttr || hAttr.includes('%')) {
          clonedSvg.setAttribute('height', String(Math.round(svgRect.height)));
        }
      }
    });

    await Promise.all(
      origImgs.map(async (origImg, idx) => {
        const clonedImg = clonedImgs[idx];
        if (!clonedImg) return;
        const inlineUrl = await imageElementToInlineDataUrl(origImg, imgDataUrlCache);
        if (inlineUrl) {
          clonedImg.setAttribute('src', inlineUrl);
        } else {
          clonedImg.removeAttribute('src');
        }
      })
    );

    const wrapper = document.createElement('div');
    wrapper.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
    wrapper.className = 'pdf-svg-root pdf-export-sheet';
    wrapper.style.width = `${widthPx}px`;
    wrapper.appendChild(clonedSection);

    const xhtml = new XMLSerializer().serializeToString(wrapper);
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${widthPx}" height="${heightPx}" viewBox="0 0 ${widthPx} ${heightPx}">` +
      `<foreignObject x="0" y="0" width="100%" height="100%">` +
      `<div xmlns="http://www.w3.org/1999/xhtml">` +
      `<style><![CDATA[${cssText}]]></style>` +
      xhtml +
      `</div>` +
      `</foreignObject>` +
      `</svg>`;

    const svgDataUrl =
      'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

    const svgImg = await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.onload = async () => {
        try {
          if (typeof img.decode === 'function') {
            await img.decode();
          }
        } catch {
          // ignore decode warning
        }
        resolve(img);
      };
      img.onerror = () => resolve(null);
      img.src = svgDataUrl;
    });

    if (!svgImg) return null;

    const dpiScale = Math.min(2.5, 14000 / Math.max(widthPx, heightPx));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(widthPx * dpiScale));
    canvas.height = Math.max(1, Math.round(heightPx * dpiScale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(svgImg, 0, 0, canvas.width, canvas.height);

    // Verify canvas is not tainted and actually painted non-white pixels
    const sample = ctx.getImageData(
      0,
      0,
      Math.min(canvas.width, 600),
      Math.min(canvas.height, 400)
    ).data;
    let hasPaintedContent = false;
    for (let i = 0; i < sample.length; i += 16) {
      if (sample[i] < 248 || sample[i + 1] < 248 || sample[i + 2] < 248) {
        hasPaintedContent = true;
        break;
      }
    }

    if (!hasPaintedContent) {
      return null;
    }

    return canvas;
  } catch {
    return null;
  }
}

async function renderSectionElementToPdf(
  doc: jsPDF,
  sectionEl: HTMLElement,
  isFirstPdfPage: boolean,
  cssText: string,
  imgDataUrlCache: Map<string, string | null>
): Promise<boolean> {
  const sectionRect = sectionEl.getBoundingClientRect();
  const pageWidthPx = sectionRect.width;
  const pageHeightPx = sectionRect.height;
  if (pageWidthPx < 10 || pageHeightPx < 10) return isFirstPdfPage;

  const baseScale = A4_WIDTH_MM / pageWidthPx;
  const rawHeightMm = pageHeightPx * baseScale;

  let scale = baseScale;
  let offsetX = 0;
  let singlePageFit = false;

  if (rawHeightMm <= A4_HEIGHT_MM + 0.6) {
    singlePageFit = true;
  } else if (rawHeightMm <= 338) {
    scale = (A4_HEIGHT_MM - 0.5) / pageHeightPx;
    offsetX = Math.max(0, (A4_WIDTH_MM - pageWidthPx * scale) / 2);
    singlePageFit = true;
  }

  const totalHeightMm = pageHeightPx * scale;

  // Map tables for repeating <thead> headers if a large section splits across pages
  const tableMap = new Map<HTMLTableElement, number>();
  const tablesMeta: TableMeta[] = [];
  const tableEls = Array.from(sectionEl.querySelectorAll('table'));
  tableEls.forEach((tbl, idx) => {
    const id = idx + 1;
    tableMap.set(tbl, id);
    const tblRect = tbl.getBoundingClientRect();
    const thead = tbl.querySelector('thead');
    const theadRect = thead ? thead.getBoundingClientRect() : null;
    tablesMeta.push({
      id,
      theadTopMm: theadRect ? (theadRect.top - sectionRect.top) * scale : 0,
      theadBottomMm: theadRect ? (theadRect.bottom - sectionRect.top) * scale : 0,
      tableBottomMm: (tblRect.bottom - sectionRect.top) * scale,
    });
  });

  const fills: DrawFillOp[] = [];
  const borderLines: DrawBorderLineOp[] = [];
  const roundedBorders: DrawRoundedBorderOp[] = [];
  const seenLineKeys = new Set<string>();
  const texts: DrawTextOp[] = [];
  const atomicIntervals: AtomicInterval[] = [];

  // Prevent splitting a table right between its <thead> and its first <tbody> row
  tableEls.forEach((tbl) => {
    const thead = tbl.querySelector('thead');
    const firstBodyRow = tbl.querySelector('tbody tr');
    if (thead && firstBodyRow) {
      const theadRect = thead.getBoundingClientRect();
      const firstRowRect = firstBodyRow.getBoundingClientRect();
      const combinedTopMm = (theadRect.top - sectionRect.top) * scale;
      const combinedBottomMm = (firstRowRect.bottom - sectionRect.top) * scale;
      if (
        combinedBottomMm - combinedTopMm > 1 &&
        combinedBottomMm - combinedTopMm <= 120
      ) {
        atomicIntervals.push({ topMm: combinedTopMm, bottomMm: combinedBottomMm });
      }
    }
  });

  const addBorderLine = (line: DrawBorderLineOp) => {
    if (line.widthMm <= 0.01) return;
    const isHoriz = Math.abs(line.y1Mm - line.y2Mm) < 0.05;
    const isVert = Math.abs(line.x1Mm - line.x2Mm) < 0.05;
    if (isHoriz) {
      const y = ((line.y1Mm + line.y2Mm) / 2).toFixed(2);
      const a = Math.min(line.x1Mm, line.x2Mm).toFixed(2);
      const b = Math.max(line.x1Mm, line.x2Mm).toFixed(2);
      const key = `H:${y}:${a}:${b}:${line.color.r},${line.color.g},${line.color.b}`;
      if (seenLineKeys.has(key)) return;
      seenLineKeys.add(key);
    } else if (isVert) {
      const x = ((line.x1Mm + line.x2Mm) / 2).toFixed(2);
      const a = Math.min(line.y1Mm, line.y2Mm).toFixed(2);
      const b = Math.max(line.y1Mm, line.y2Mm).toFixed(2);
      const key = `V:${x}:${a}:${b}:${line.color.r},${line.color.g},${line.color.b}`;
      if (seenLineKeys.has(key)) return;
      seenLineKeys.add(key);
    }
    borderLines.push(line);
  };

  // Attempt 1: Render exact Chromium DOM visual layer via SVG <foreignObject>
  const foreignCanvas = await renderSectionViaForeignObject(
    sectionEl,
    pageWidthPx,
    pageHeightPx,
    cssText,
    imgDataUrlCache
  );

  // Walk elements for intervals, text runs (and fallback vector primitives if needed)
  const allElements: HTMLElement[] = [
    sectionEl,
    ...Array.from(sectionEl.querySelectorAll<HTMLElement>('*')),
  ];

  const imgPromises: Array<Promise<DrawImageOp | null>> = [];

  for (const el of allElements) {
    if (isElementHidden(el, sectionEl)) continue;

    const rect = el.getBoundingClientRect();
    if (rect.width <= 0.2 || rect.height <= 0.2) continue;

    const cs = window.getComputedStyle(el);
    const xMm = offsetX + (rect.left - sectionRect.left) * scale;
    const yMm = (rect.top - sectionRect.top) * scale;
    const wMm = rect.width * scale;
    const hMm = rect.height * scale;
    const { tableId, isThead } = getEnclosingTableInfo(el, tableMap);

    if (
      el.tagName === 'TR' ||
      el.tagName === 'IMG' ||
      el.classList.contains('break-inside-avoid')
    ) {
      if (hMm > 1 && hMm <= 265) {
        atomicIntervals.push({ topMm: yMm, bottomMm: yMm + hMm });
      }
    }

    if (el.tagName === 'H2' && el.nextElementSibling) {
      const nextRect = el.nextElementSibling.getBoundingClientRect();
      const pairBottomMm = (nextRect.bottom - sectionRect.top) * scale;
      if (pairBottomMm - yMm > 1 && pairBottomMm - yMm <= 90) {
        atomicIntervals.push({ topMm: yMm, bottomMm: pairBottomMm });
      }
    }

    if (!foreignCanvas) {
      const radiusPx = parseFloat(cs.borderTopLeftRadius) || 0;
      const rxMm = Math.min(radiusPx * scale, wMm / 2, hMm / 2);

      const bgColor = parseCssColor(cs.backgroundColor);
      if (
        bgColor &&
        !(
          el === sectionEl &&
          bgColor.r === 255 &&
          bgColor.g === 255 &&
          bgColor.b === 255
        )
      ) {
        fills.push({
          xMm,
          yMm,
          wMm,
          hMm,
          rxMm,
          color: bgColor,
          tableId,
          isThead,
        });
      }

      if (el !== sectionEl) {
        const btW = parseFloat(cs.borderTopWidth) || 0;
        const brW = parseFloat(cs.borderRightWidth) || 0;
        const bbW = parseFloat(cs.borderBottomWidth) || 0;
        const blW = parseFloat(cs.borderLeftWidth) || 0;

        const btColor = btW > 0 ? parseCssColor(cs.borderTopColor) : null;
        const brColor = brW > 0 ? parseCssColor(cs.borderRightColor) : null;
        const bbColor = bbW > 0 ? parseCssColor(cs.borderBottomColor) : null;
        const blColor = blW > 0 ? parseCssColor(cs.borderLeftColor) : null;

        const hasUniformRoundedBorder =
          rxMm > 0.6 &&
          btW > 0 &&
          btW === brW &&
          btW === bbW &&
          btW === blW &&
          btColor &&
          brColor &&
          bbColor &&
          blColor &&
          btColor.r === brColor.r &&
          btColor.g === brColor.g &&
          btColor.b === brColor.b;

        if (hasUniformRoundedBorder && btColor) {
          roundedBorders.push({
            xMm,
            yMm,
            wMm,
            hMm,
            rxMm,
            widthMm: btW * scale,
            color: btColor,
          });
        } else {
          if (btW > 0 && btColor) {
            addBorderLine({
              x1Mm: xMm,
              y1Mm: yMm,
              x2Mm: xMm + wMm,
              y2Mm: yMm,
              widthMm: btW * scale,
              color: btColor,
              tableId,
              isThead,
            });
          }
          if (bbW > 0 && bbColor) {
            addBorderLine({
              x1Mm: xMm,
              y1Mm: yMm + hMm,
              x2Mm: xMm + wMm,
              y2Mm: yMm + hMm,
              widthMm: bbW * scale,
              color: bbColor,
              tableId,
              isThead,
            });
          }
          if (blW > 0 && blColor) {
            addBorderLine({
              x1Mm: xMm,
              y1Mm: yMm,
              x2Mm: xMm,
              y2Mm: yMm + hMm,
              widthMm: blW * scale,
              color: blColor,
              tableId,
              isThead,
            });
          }
          if (brW > 0 && brColor) {
            addBorderLine({
              x1Mm: xMm + wMm,
              y1Mm: yMm,
              x2Mm: xMm + wMm,
              y2Mm: yMm + hMm,
              widthMm: brW * scale,
              color: brColor,
              tableId,
              isThead,
            });
          }
        }
      }

      if (el.tagName === 'IMG') {
        imgPromises.push(
          extractDomImageOp(
            el as HTMLImageElement,
            sectionEl,
            sectionRect,
            scale,
            offsetX
          )
        );
      }
    }

    // Native CSS List Markers (<ol className="list-decimal">, <ul className="list-disc">)
    if (el.tagName === 'LI') {
      const listType = cs.listStyleType;
      if (listType && listType !== 'none') {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let firstTextNode: Text | null = null;
        let firstNonWsIdx = -1;
        let tn: Node | null;
        while ((tn = walker.nextNode())) {
          const txt = tn.textContent || '';
          const matchIdx = txt.search(/\S/);
          if (matchIdx !== -1) {
            firstTextNode = tn as Text;
            firstNonWsIdx = matchIdx;
            break;
          }
        }
        if (firstTextNode && firstNonWsIdx >= 0) {
          const r = document.createRange();
          r.setStart(firstTextNode, firstNonWsIdx);
          r.setEnd(firstTextNode, firstNonWsIdx + 1);
          const cRect = r.getBoundingClientRect();
          if (cRect.width > 0 && cRect.height > 0) {
            const meta = getFontMetadata(el, scale);
            let markerStr = '•';
            if (listType === 'decimal') {
              const parentList = el.parentElement;
              const startNum =
                parentList && parentList.tagName === 'OL'
                  ? (parentList as HTMLOListElement).start || 1
                  : 1;
              const liSiblings = parentList
                ? Array.from(parentList.children).filter((c) => c.tagName === 'LI')
                : [el];
              const idx = Math.max(0, liSiblings.indexOf(el));
              markerStr = `${startNum + idx}.`;
            }
            const rightAnchorMm =
              offsetX + (cRect.left - sectionRect.left - 3.8) * scale;
            const baselineMm = computeBaselineMm(
              cRect.top,
              cRect.height,
              meta.fontSizePx,
              sectionRect.top,
              scale
            );
            const topMm = (cRect.top - sectionRect.top) * scale;
            const bottomMm = (cRect.bottom - sectionRect.top) * scale;
            texts.push({
              text: markerStr,
              xMm: Math.max(0, rightAnchorMm - 4),
              rightMm: rightAnchorMm,
              baselineMm,
              topMm,
              bottomMm,
              fontSizePt: meta.fontSizePt,
              fontFamily: meta.fontFamily,
              fontStyle: listType === 'decimal' ? meta.fontStyle : 'bold',
              color: meta.color,
              textAlign: 'right',
              allowAutoAlign: true,
              tableId,
              isThead,
            });
          }
        }
      }
    }
  }

  // Extract all visible Text nodes with exact line-by-line client rects
  const textWalker = document.createTreeWalker(sectionEl, NodeFilter.SHOW_TEXT);
  const fullRange = document.createRange();
  const charRange = document.createRange();

  let node: Node | null;
  while ((node = textWalker.nextNode())) {
    const textNode = node as Text;
    const raw = textNode.textContent || '';
    if (!raw.trim()) continue;

    const parentEl = textNode.parentElement;
    if (!parentEl || isElementHidden(parentEl, sectionEl)) continue;

    fullRange.selectNodeContents(textNode);
    const nodeRects = fullRange.getClientRects();
    if (!nodeRects || nodeRects.length === 0) continue;

    const meta = getFontMetadata(parentEl, scale);
    const textAlign = getBlockAlign(parentEl);
    const { tableId, isThead } = getEnclosingTableInfo(parentEl, tableMap);
    const isPreLike =
      meta.whiteSpace === 'pre' ||
      meta.whiteSpace === 'pre-wrap' ||
      meta.whiteSpace === 'pre-line';

    if (nodeRects.length === 1 && !raw.includes('\n')) {
      const startIdx = raw.search(/\S/);
      let endIdx = raw.length;
      while (endIdx > startIdx && /\s/.test(raw[endIdx - 1])) {
        endIdx--;
      }
      if (startIdx !== -1 && endIdx > startIdx) {
        charRange.setStart(textNode, startIdx);
        charRange.setEnd(textNode, endIdx);
        const exactRect = charRange.getBoundingClientRect();
        if (exactRect.width > 0.2 && exactRect.height > 0.2) {
          let str = raw.slice(startIdx, endIdx);
          if (!isPreLike) {
            str = str.replace(/\s+/g, ' ');
          }
          str = sanitizePdfText(applyCssTextTransform(str, meta.textTransform));
          if (str.trim()) {
            const leftMm = offsetX + (exactRect.left - sectionRect.left) * scale;
            const rightMm = offsetX + (exactRect.right - sectionRect.left) * scale;
            const topMm = (exactRect.top - sectionRect.top) * scale;
            const bottomMm = (exactRect.bottom - sectionRect.top) * scale;
            const baselineMm = computeBaselineMm(
              exactRect.top,
              exactRect.height,
              meta.fontSizePx,
              sectionRect.top,
              scale
            );
            texts.push({
              text: str,
              xMm: leftMm,
              rightMm,
              baselineMm,
              topMm,
              bottomMm,
              fontSizePt: meta.fontSizePt,
              fontFamily: meta.fontFamily,
              fontStyle: meta.fontStyle,
              color: meta.color,
              textAlign,
              allowAutoAlign: true,
              tableId,
              isThead,
            });
            atomicIntervals.push({ topMm, bottomMm });
          }
        }
      }
      continue;
    }

    interface CharBox {
      char: string;
      left: number;
      right: number;
      top: number;
      bottom: number;
      height: number;
    }
    const visualLines: CharBox[][] = [];
    let currentLine: CharBox[] = [];
    let currentLineTop = Number.NaN;

    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i];
      if (ch === '\r') continue;
      if (ch === '\n' && isPreLike) {
        if (currentLine.length > 0) {
          visualLines.push(currentLine);
          currentLine = [];
          currentLineTop = Number.NaN;
        }
        continue;
      }

      charRange.setStart(textNode, i);
      charRange.setEnd(textNode, i + 1);
      const cRects = charRange.getClientRects();
      if (!cRects || cRects.length === 0) continue;

      const cr = cRects[cRects.length - 1];
      if (cr.width <= 0 && cr.height <= 0) continue;

      const box: CharBox = {
        char: ch,
        left: cr.left,
        right: cr.right,
        top: cr.top,
        bottom: cr.bottom,
        height: cr.height,
      };

      if (
        currentLine.length === 0 ||
        Math.abs(cr.top - currentLineTop) <= Math.max(3, meta.fontSizePx * 0.45)
      ) {
        if (currentLine.length === 0) {
          currentLineTop = cr.top;
        }
        currentLine.push(box);
      } else {
        visualLines.push(currentLine);
        currentLine = [box];
        currentLineTop = cr.top;
      }
    }
    if (currentLine.length > 0) {
      visualLines.push(currentLine);
    }

    for (const lineBoxes of visualLines) {
      let s = 0;
      let e = lineBoxes.length;
      while (s < e && /\s/.test(lineBoxes[s].char)) s++;
      while (e > s && /\s/.test(lineBoxes[e - 1].char)) e--;
      if (s >= e) continue;

      const trimmed = lineBoxes.slice(s, e);
      let assembled = '';
      let prevWasWs = false;
      for (const cb of trimmed) {
        const isWs = /\s/.test(cb.char);
        if (isWs) {
          if (!isPreLike && prevWasWs) continue;
          assembled += ' ';
          prevWasWs = true;
        } else {
          assembled += cb.char;
          prevWasWs = false;
        }
      }

      const finalLineText = sanitizePdfText(
        applyCssTextTransform(assembled, meta.textTransform)
      );
      if (!finalLineText.trim()) continue;

      const firstB = trimmed[0];
      const lastB = trimmed[trimmed.length - 1];
      const minTop = Math.min(...trimmed.map((b) => b.top));
      const maxBottom = Math.max(...trimmed.map((b) => b.bottom));
      const maxH = Math.max(...trimmed.map((b) => b.height));

      const leftMm = offsetX + (firstB.left - sectionRect.left) * scale;
      const rightMm = offsetX + (lastB.right - sectionRect.left) * scale;
      const topMm = (minTop - sectionRect.top) * scale;
      const bottomMm = (maxBottom - sectionRect.top) * scale;
      const baselineMm = computeBaselineMm(
        minTop,
        maxH,
        meta.fontSizePx,
        sectionRect.top,
        scale
      );

      texts.push({
        text: finalLineText,
        xMm: leftMm,
        rightMm,
        baselineMm,
        topMm,
        bottomMm,
        fontSizePt: meta.fontSizePt,
        fontFamily: meta.fontFamily,
        fontStyle: meta.fontStyle,
        color: meta.color,
        textAlign,
        allowAutoAlign: true,
        tableId,
        isThead,
      });
      atomicIntervals.push({ topMm, bottomMm });
    }
  }

  texts.sort((a, b) => a.baselineMm - b.baselineMm || a.xMm - b.xMm);
  for (let i = 0; i < texts.length; i++) {
    const cur = texts[i];
    const hasSameLineSibling = texts.some(
      (other, idx) =>
        idx !== i &&
        Math.abs(other.baselineMm - cur.baselineMm) < 1.3 &&
        Math.abs(other.xMm - cur.xMm) < 160
    );
    if (hasSameLineSibling) {
      cur.allowAutoAlign = false;
    }
  }

  const slices: PageSlice[] = [];
  if (singlePageFit) {
    slices.push({
      topMm: 0,
      bottomMm: totalHeightMm + 0.5,
      padTopMm: 0,
    });
  } else {
    let curTop = 0;
    let firstSlice = true;
    while (curTop < totalHeightMm - 0.5) {
      const padTopMm = firstSlice ? 0 : 7;
      const activeTable = !firstSlice
        ? tablesMeta.find(
            (t) =>
              t.theadBottomMm > t.theadTopMm &&
              curTop >= t.theadBottomMm - 1.5 &&
              curTop < t.tableBottomMm - 5
          )
        : undefined;
      const theadH = activeTable
        ? activeTable.theadBottomMm - activeTable.theadTopMm
        : 0;
      const maxContentH = (firstSlice ? 291 : 283) - theadH;
      let targetBottom = Math.min(totalHeightMm, curTop + maxContentH);

      if (targetBottom < totalHeightMm - 0.5) {
        const straddling = atomicIntervals.filter(
          (iv) => iv.topMm < targetBottom - 0.25 && iv.bottomMm > targetBottom + 0.25
        );
        if (straddling.length > 0) {
          const earliestTop = Math.min(...straddling.map((iv) => iv.topMm));
          if (earliestTop > curTop + 22) {
            targetBottom = earliestTop - 0.5;
          }
        }
      }

      slices.push({
        topMm: curTop,
        bottomMm: targetBottom,
        padTopMm,
        repeatTable: activeTable,
      });
      curTop = targetBottom;
      firstSlice = false;
    }
  }

  let firstPageFlag = isFirstPdfPage;

  if (foreignCanvas) {
    const drawWidthMm = pageWidthPx * scale;
    const canvasScalePerMm = foreignCanvas.height / totalHeightMm;

    for (const slice of slices) {
      if (!firstPageFlag) {
        doc.addPage();
      }
      firstPageFlag = false;

      const repTbl = slice.repeatTable;
      const theadH = repTbl ? repTbl.theadBottomMm - repTbl.theadTopMm : 0;

      if (repTbl && theadH > 0) {
        const sy = Math.max(0, Math.round(repTbl.theadTopMm * canvasScalePerMm));
        const sh = Math.max(
          1,
          Math.min(
            foreignCanvas.height - sy,
            Math.round(theadH * canvasScalePerMm)
          )
        );
        const headCanvas = document.createElement('canvas');
        headCanvas.width = foreignCanvas.width;
        headCanvas.height = sh;
        const hCtx = headCanvas.getContext('2d');
        if (hCtx) {
          hCtx.fillStyle = '#ffffff';
          hCtx.fillRect(0, 0, headCanvas.width, headCanvas.height);
          hCtx.drawImage(
            foreignCanvas,
            0,
            sy,
            foreignCanvas.width,
            sh,
            0,
            0,
            headCanvas.width,
            sh
          );
          doc.addImage(
            headCanvas.toDataURL('image/jpeg', 0.94),
            'JPEG',
            offsetX,
            slice.padTopMm,
            drawWidthMm,
            sh / canvasScalePerMm
          );
        }
      }

      const sliceH = Math.min(totalHeightMm, slice.bottomMm) - slice.topMm;
      const sy = Math.max(0, Math.round(slice.topMm * canvasScalePerMm));
      const sh = Math.max(
        1,
        Math.min(foreignCanvas.height - sy, Math.round(sliceH * canvasScalePerMm))
      );

      if (slices.length === 1) {
        doc.addImage(
          foreignCanvas.toDataURL('image/jpeg', 0.94),
          'JPEG',
          offsetX,
          slice.padTopMm,
          drawWidthMm,
          totalHeightMm
        );
      } else {
        const sliceCanvas = document.createElement('canvas');
        sliceCanvas.width = foreignCanvas.width;
        sliceCanvas.height = sh;
        const sCtx = sliceCanvas.getContext('2d');
        if (sCtx) {
          sCtx.fillStyle = '#ffffff';
          sCtx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
          sCtx.drawImage(
            foreignCanvas,
            0,
            sy,
            foreignCanvas.width,
            sh,
            0,
            0,
            sliceCanvas.width,
            sh
          );
          doc.addImage(
            sliceCanvas.toDataURL('image/jpeg', 0.94),
            'JPEG',
            offsetX,
            slice.padTopMm + theadH,
            drawWidthMm,
            sh / canvasScalePerMm
          );
        }
      }

      // Overlay invisible selectable/searchable vector text layer at exact coordinates
      const contentShiftY = slice.padTopMm + theadH - slice.topMm;
      const sliceTexts = texts.filter((t) => {
        const mid = (t.topMm + t.bottomMm) / 2;
        return mid >= slice.topMm && mid <= slice.bottomMm;
      });
      for (let i = 0; i < sliceTexts.length; i++) {
        const t = sliceTexts[i];
        const nextSameLine =
          i + 1 < sliceTexts.length &&
          Math.abs(sliceTexts[i + 1].baselineMm - t.baselineMm) < 1.3 &&
          sliceTexts[i + 1].xMm > t.xMm
            ? sliceTexts[i + 1].xMm
            : undefined;
        drawTextRun(doc, t, t.baselineMm + contentShiftY, {
          invisible: true,
          neighborLeftMm: nextSameLine,
        });
      }
    }

    return firstPageFlag;
  }

  // Fallback 4-Pass Vector Renderer (when SVG foreignObject is unavailable)
  const images = (await Promise.all(imgPromises)).filter(
    (im): im is DrawImageOp => im !== null
  );

  for (const slice of slices) {
    if (!firstPageFlag) {
      doc.addPage();
    }
    firstPageFlag = false;

    const repTbl = slice.repeatTable;
    const theadH = repTbl ? repTbl.theadBottomMm - repTbl.theadTopMm : 0;

    if (repTbl && theadH > 0) {
      const repShiftY = slice.padTopMm - repTbl.theadTopMm;
      for (const f of fills) {
        if (f.tableId === repTbl.id && f.isThead) {
          doc.setFillColor(f.color.r, f.color.g, f.color.b);
          doc.rect(f.xMm, f.yMm + repShiftY, f.wMm, f.hMm, 'F');
        }
      }
      for (const b of borderLines) {
        if (b.tableId === repTbl.id && b.isThead) {
          doc.setDrawColor(b.color.r, b.color.g, b.color.b);
          doc.setLineWidth(b.widthMm);
          doc.line(b.x1Mm, b.y1Mm + repShiftY, b.x2Mm, b.y2Mm + repShiftY);
        }
      }
      const repTexts = texts.filter((t) => t.tableId === repTbl.id && t.isThead);
      for (let i = 0; i < repTexts.length; i++) {
        const t = repTexts[i];
        const next =
          i + 1 < repTexts.length &&
          Math.abs(repTexts[i + 1].baselineMm - t.baselineMm) < 1.3
            ? repTexts[i + 1].xMm
            : undefined;
        drawTextRun(doc, t, t.baselineMm + repShiftY, { neighborLeftMm: next });
      }
    }

    const contentShiftY = slice.padTopMm + theadH - slice.topMm;

    for (const f of fills) {
      const fBottom = f.yMm + f.hMm;
      if (fBottom <= slice.topMm || f.yMm >= slice.bottomMm) continue;

      const clampedTop = Math.max(f.yMm, slice.topMm);
      const clampedBottom = Math.min(fBottom, slice.bottomMm);
      const clampedH = clampedBottom - clampedTop;
      if (clampedH <= 0.05) continue;

      const drawY = clampedTop + contentShiftY;
      const isUnclipped = clampedTop === f.yMm && clampedBottom === fBottom;

      doc.setFillColor(f.color.r, f.color.g, f.color.b);
      if (isUnclipped && f.rxMm > 0.6) {
        doc.roundedRect(f.xMm, drawY, f.wMm, clampedH, f.rxMm, f.rxMm, 'F');
      } else {
        doc.rect(f.xMm, drawY, f.wMm, clampedH, 'F');
      }
    }

    for (const im of images) {
      const midY = im.yMm + im.hMm / 2;
      if (midY < slice.topMm || midY > slice.bottomMm) continue;
      doc.addImage(
        im.dataUrl,
        im.format,
        im.xMm,
        im.yMm + contentShiftY,
        im.wMm,
        im.hMm
      );
    }

    for (const rb of roundedBorders) {
      const rbBottom = rb.yMm + rb.hMm;
      if (rbBottom <= slice.topMm || rb.yMm >= slice.bottomMm) continue;
      const clampedTop = Math.max(rb.yMm, slice.topMm);
      const clampedBottom = Math.min(rbBottom, slice.bottomMm);
      const clampedH = clampedBottom - clampedTop;
      if (clampedH <= 0.05) continue;

      doc.setDrawColor(rb.color.r, rb.color.g, rb.color.b);
      doc.setLineWidth(rb.widthMm);
      if (clampedTop === rb.yMm && clampedBottom === rbBottom) {
        doc.roundedRect(
          rb.xMm,
          clampedTop + contentShiftY,
          rb.wMm,
          clampedH,
          rb.rxMm,
          rb.rxMm,
          'S'
        );
      } else {
        doc.rect(rb.xMm, clampedTop + contentShiftY, rb.wMm, clampedH, 'S');
      }
    }

    for (const b of borderLines) {
      const minY = Math.min(b.y1Mm, b.y2Mm);
      const maxY = Math.max(b.y1Mm, b.y2Mm);
      if (maxY < slice.topMm - 0.1 || minY > slice.bottomMm + 0.1) continue;

      const cY1 = Math.min(slice.bottomMm, Math.max(slice.topMm, b.y1Mm));
      const cY2 = Math.min(slice.bottomMm, Math.max(slice.topMm, b.y2Mm));
      if (
        Math.abs(b.x1Mm - b.x2Mm) < 0.05 &&
        Math.abs(cY2 - cY1) < 0.05
      ) {
        continue;
      }

      doc.setDrawColor(b.color.r, b.color.g, b.color.b);
      doc.setLineWidth(b.widthMm);
      doc.line(b.x1Mm, cY1 + contentShiftY, b.x2Mm, cY2 + contentShiftY);
    }

    const sliceTexts = texts.filter((t) => {
      const mid = (t.topMm + t.bottomMm) / 2;
      return mid >= slice.topMm && mid <= slice.bottomMm;
    });

    for (let i = 0; i < sliceTexts.length; i++) {
      const t = sliceTexts[i];
      const nextSameLine =
        i + 1 < sliceTexts.length &&
        Math.abs(sliceTexts[i + 1].baselineMm - t.baselineMm) < 1.3 &&
        sliceTexts[i + 1].xMm > t.xMm
          ? sliceTexts[i + 1].xMm
          : undefined;
      drawTextRun(doc, t, t.baselineMm + contentShiftY, {
        neighborLeftMm: nextSameLine,
      });
    }
  }

  return firstPageFlag;
}

/**
 * Fallback programmatic vector PDF generator when no browser DOM container is available.
 */
function buildProgrammaticFallbackPdf(doc: jsPDF, report: TrainingReport): void {
  const marginL = 15;
  const marginR = 15;
  const contentW = A4_WIDTH_MM - marginL - marginR;
  const activeEvalRule = getCourseEvaluationRule(report.intitule, report.noteMax);
  const evalStats = calculateEvaluationStats(
    report.evaluations,
    activeEvalRule.passThreshold,
    activeEvalRule.noteMax,
    report.intitule
  );
  const attendanceColumns = resolveEffectiveAttendanceColumns(report);
  const { presentCount, absentCount } = getParticipantAttendanceCounts(
    report.participants,
    attendanceColumns,
    report.datesAssiduiteList
  );
  const attendanceSummary =
    report.remarqueAssiduite ||
    buildAttendanceSummary(report.participants, report.datesAssiduiteList);

  let y = 20;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(30, 58, 95);
  doc.text('RAPPORT DE FORMATION', A4_WIDTH_MM / 2, y, { align: 'center' });
  y += 7;
  doc.setFontSize(10.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    sanitizePdfText((report.intitule || '').toUpperCase()),
    A4_WIDTH_MM / 2,
    y,
    { align: 'center' }
  );
  y += 6;
  doc.setDrawColor(14, 116, 144);
  doc.setLineWidth(0.8);
  doc.line(marginL, y, A4_WIDTH_MM - marginR, y);
  y += 6;

  autoTable(doc, {
    startY: y,
    margin: { left: marginL, right: marginR },
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 9 },
    body: [
      ['Intitulé', sanitizePdfText(report.intitule)],
      ['Formateur', sanitizePdfText(report.formateur)],
      ['Dates', sanitizePdfText(report.dates)],
      ['Durée', sanitizePdfText(report.duree)],
      ['Lieu', sanitizePdfText(report.lieu)],
      ['Nombre de participants présents', String(presentCount)],
      ['Nombre de participants absents', String(absentCount)],
    ],
  });

  const lastY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ??
    y + 50;
  y = lastY + 8;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(30, 58, 95);
  doc.text('1. OBJECTIFS DE LA FORMATION', marginL, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  const objItems = parseObjectiveItems(report.objectifs);
  const objText =
    objItems.length > 1
      ? objItems.map((it) => `• ${it}`).join('\n')
      : report.objectifs;
  const objLines = doc.splitTextToSize(sanitizePdfText(objText), contentW) as string[];
  doc.text(objLines, marginL, y);
  y += objLines.length * 4.5 + 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(30, 58, 95);
  doc.text('2. PARTICIPANTS ET ASSIDUITÉ', marginL, y);
  y += 4;

  autoTable(doc, {
    startY: y,
    margin: { left: marginL, right: marginR },
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 8.5 },
    headStyles: { fillColor: [30, 58, 95], textColor: [255, 255, 255] },
    head: [
      [
        'Matricule',
        'Nom et prénoms',
        'Fonction',
        ...attendanceColumns.map((d) => sanitizePdfText(d)),
      ],
    ],
    body: (report.participants || []).map((p, idx) => [
      sanitizePdfText(p.matricule || '-'),
      sanitizePdfText(p.nom || `Participant ${idx + 1}`),
      sanitizePdfText(p.fonction || ''),
      ...attendanceColumns.map((d) => {
        return sanitizePdfText(
          normalizePresenceLabel(
            getParticipantAttendanceValue(p.assiduite, d, report.datesAssiduiteList)
          )
        );
      }),
    ]),
  });

  doc.addPage();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(30, 58, 95);
  doc.text('3. PROGRAMME DE LA FORMATION', marginL, 20);

  autoTable(doc, {
    startY: 25,
    margin: { left: marginL, right: marginR },
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 8.8 },
    headStyles: { fillColor: [30, 58, 95], textColor: [255, 255, 255] },
    head: [['Session', 'Contenu et points abordés']],
    body: [
      [
        sanitizePdfText(report.sessionTheoriqueTitre || 'Session théorique'),
        sanitizePdfText(
          (report.sessionTheoriquePoints || [])
            .map((pt, i) => `${i + 1}. ${pt}`)
            .join('\n')
        ),
      ],
    ],
  });

  doc.addPage();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(30, 58, 95);
  doc.text('4. MÉTHODES ET OUTILS PÉDAGOGIQUES', marginL, 20);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(51, 65, 85);
  doc.text(
    sanitizePdfText((report.methodesPedagogiques || []).map((m) => `• ${m}`).join('\n')),
    marginL,
    26
  );

  autoTable(doc, {
    startY: 60,
    margin: { left: marginL, right: marginR },
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 8.5 },
    headStyles: { fillColor: [30, 58, 95], textColor: [255, 255, 255] },
    head: [['Participant', 'Éval. initiale', 'Éval. finale', 'Résultat', 'Observation']],
    body: (report.evaluations || []).map((ev, idx) => [
      sanitizePdfText(ev.nom || `Participant ${idx + 1}`),
      sanitizePdfText(ev.scoreInitial),
      sanitizePdfText(ev.scoreFinal),
      sanitizePdfText(ev.resultat),
      sanitizePdfText(ev.observation),
    ]),
  });

  doc.addPage();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(30, 58, 95);
  doc.text("6. RÉSULTATS DE L'ENQUÊTE DE SATISFACTION", marginL, 20);

  autoTable(doc, {
    startY: 25,
    margin: { left: marginL, right: marginR },
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 8.4 },
    headStyles: { fillColor: [30, 58, 95], textColor: [255, 255, 255] },
    head: [['Participant', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'Taux (%)']],
    body: (report.satisfactionRows || []).map((s, idx) => [
      sanitizePdfText(resolveSatisfactionRowDisplayName(s, idx, report.participants)),
      String(s.a),
      String(s.b),
      String(s.c),
      String(s.d),
      String(s.e),
      String(s.f),
      String(s.g),
      `${Math.round(((s.moyenne || 0) / 4) * 100)} %`,
    ]),
  });

  doc.addPage();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(30, 58, 95);
  doc.text('8. CONCLUSION GÉNÉRALE', marginL, 20);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  const concLines = doc.splitTextToSize(
    sanitizePdfText(report.conclusionGenerale || attendanceSummary),
    contentW
  ) as string[];
  doc.text(concLines, marginL, 26);

  void CRITERIA_DEFINITIONS;
  void evalStats;
}

/**
 * Generates an A4 PDF matching the exact rendered "Aperçu officiel & PDF"
 * (pixel-exact Chromium layout + selectable/searchable vector text layer)
 * and immediately triggers a direct browser download.
 */
export async function downloadEditablePdfReport(
  report: TrainingReport,
  previewContainer?: HTMLElement | null
): Promise<GeneratedPdfResult> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const sectionElements = previewContainer
    ? Array.from(previewContainer.querySelectorAll<HTMLElement>('section.pdf-page'))
    : [];

  if (sectionElements.length > 0 && typeof window !== 'undefined') {
    const cssText = collectAllDocumentCss();
    const imgDataUrlCache = new Map<string, string | null>();
    let isFirstPdfPage = true;
    for (const sectionEl of sectionElements) {
      isFirstPdfPage = await renderSectionElementToPdf(
        doc,
        sectionEl,
        isFirstPdfPage,
        cssText,
        imgDataUrlCache
      );
    }
  } else {
    buildProgrammaticFallbackPdf(doc, report);
  }

  const fileName = `${buildReportFileBaseName(report)}.pdf`;

  const pdfBlob = doc.output('blob');
  const blobUrl = URL.createObjectURL(pdfBlob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = fileName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => {
    URL.revokeObjectURL(blobUrl);
  }, 15_000);

  return {
    fileName,
    pageCount: doc.getNumberOfPages(),
  };
}
