import { Resvg } from '@resvg/resvg-js';
import { toPdf } from '../core/pdf.ts';
import { toSvg } from '../core/svg.ts';
import type { Page } from '../core/page.ts';

export function exportSvg(page: Page): string {
  return toSvg(page.scene, { physicalWidthMm: page.widthMm });
}

export function exportPdf(pages: Page[], title?: string): Uint8Array {
  return toPdf(pages.map((p) => ({ scene: p.scene, widthMm: p.widthMm })), title);
}

export function exportPng(page: Page, dpi = 300): Uint8Array {
  const width = Math.round((page.widthMm / 25.4) * dpi);
  const height = Math.round((page.heightMm / 25.4) * dpi);
  if (width * height > 120e6) throw new Error(`PNG de ${width}×${height} px é grande demais; reduza --dpi.`);
  const resvg = new Resvg(toSvg(page.scene), {
    fitTo: { mode: 'width', value: width },
    font: { loadSystemFonts: true, defaultFontFamily: 'Arial' },
  });
  return resvg.render().asPng();
}
