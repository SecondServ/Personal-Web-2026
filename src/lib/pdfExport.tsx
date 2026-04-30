import type { OutputType, TemplateStyle } from './types';
import { buildPrintHtml } from './buildPrintHtml';

/**
 * Convert AI-generated text (may be markdown or HTML-contaminated) to clean markdown.
 */
function sanitize(raw: string): string {
  return raw
    .replace(/<hr\s*\/?>/gi, '---')
    .replace(/<strong>([\s\S]*?)<\/strong>/gi, '**$1**')
    .replace(/<b>([\s\S]*?)<\/b>/gi, '**$1**')
    .replace(/<em>([\s\S]*?)<\/em>/gi, '*$1*')
    .replace(/<i>([\s\S]*?)<\/i>/gi, '*$1*')
    .replace(/<h1>([\s\S]*?)<\/h1>/gi, '# $1')
    .replace(/<h2>([\s\S]*?)<\/h2>/gi, '## $1')
    .replace(/<h3>([\s\S]*?)<\/h3>/gi, '### $1')
    .replace(/<li>([\s\S]*?)<\/li>/gi, '- $1')
    .replace(/<\/?(ul|ol)[^>]*>/gi, '')
    .replace(/<\/p>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<p[^>]*>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\n{4,}/g, '\n\n\n')
    // Strip editor-only annotations that must not appear in the printed PDF
    .replace(/\s*\(Note:[^)]*profile[- ]sourced[^)]*\)/gi, '')
    .trim();
}

/**
 * Downloads the current document as a PDF that exactly matches the preview.
 * Renders via Puppeteer (server-side) so fonts, colors, and dividers are identical.
 * Content is auto-scaled to fill exactly one A4 page.
 */
export async function downloadAsPDF(
  content: string,
  template: TemplateStyle,
  filenameBase: string = 'document',
  outputType: OutputType = 'resume',
) {
  const html = buildPrintHtml(sanitize(content), template, outputType);

  const res = await fetch('/api/export-pdf', {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({ html, filename: filenameBase, outputType }),
  });

  if (!res.ok) throw new Error(`PDF export failed: ${res.status}`);

  const blob = await res.blob();
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = `${filenameBase}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
