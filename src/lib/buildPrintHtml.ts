import { markdownToHtml } from './markdownToHtml';
import type { OutputType, TemplateStyle } from './types';

// Root font size (pt). The API route will override this to scale content.
export const BASE_FONT_PT = 10;

// All spacing is in `em` so it scales automatically when we change html { font-size }.
// Only A4 width/height and the outer padding stay in absolute `mm` units.
// Padding by document type:
//   resume / email  → 8mm top/bottom · 14mm left/right
//   cover-letter    → 8mm top/bottom · 20mm left/right
const makeBase = (hPad: string) => `
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

@page { size: A4; margin: 0; }

html {
  font-size: ${BASE_FONT_PT}pt;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}

body {
  width: 210mm;
  background: white;
  font-family: Georgia, 'Times New Roman', serif;
  font-size: 1rem;
  line-height: 1.5;
  color: #1a1a1a;
}

/* Fixed outer padding — stays in mm regardless of font scale */
#resume-root {
  padding: 8mm ${hPad};
  width: 210mm;
}

h1 { font-size: 2em; font-weight: 700; margin-bottom: 0.2em; text-align: center; }

/* Contact line — the <p> immediately after h1 */
h1 + p { text-align: center; }

h2 {
  font-size: 0.75em;
  font-weight: 700;
  margin-top: 1.2em;
  margin-bottom: 0.4em;
  padding-bottom: 0.3em;
  text-transform: uppercase;
  letter-spacing: 0.08em;
}

h3 { font-size: 0.95em; font-weight: 600; margin-top: 0.6em; margin-bottom: 0.15em; }

p  { font-size: 0.9em; margin-bottom: 0.25em; }

ul { margin: 0.2em 0 0.4em 1.25em; list-style-type: disc; }
li { font-size: 0.9em; margin-bottom: 0.12em; }

hr { border: none; border-top: 1px solid #e5e7eb; margin: 0.4em 0; }

strong { font-weight: 700; }
em     { font-style: italic; }

a {
  color: inherit;
  text-decoration: underline;
  text-decoration-color: #9ca3af;
  text-underline-offset: 2px;
}

/* Right-aligned date / location */
.flex-header {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 0.5em;
  margin-top: 0.6em;
  margin-bottom: 0.15em;
}
.date-right {
  font-size: 0.85em;
  color: #6b7280;
  white-space: nowrap;
  flex-shrink: 0;
}
.gap { height: 0.2em; }
`;

const THEME: Record<TemplateStyle, string> = {
  modern: `
    h2 { border-bottom: 2px solid #2563eb; color: #1e40af; }
  `,
  classic: `
    h2 { border-bottom: 1.5px solid #374151; color: #111827; }
  `,
  minimal: `
    body { font-family: 'Helvetica Neue', Arial, sans-serif; }
    h2   { color: #6b7280; font-weight: 500; border-bottom: 1px solid #e5e7eb; }
  `,
  creative: `
    h1 { color: #7c3aed; }
    h2 { color: #7c3aed; border-left: 3px solid #7c3aed; padding-left: 0.5em; border-bottom: none; }
  `,
};

export function buildPrintHtml(
  content: string,
  template: TemplateStyle,
  outputType: OutputType = 'resume',
): string {
  const hPad = outputType === 'cover-letter' ? '20mm' : '14mm';
  const BASE  = makeBase(hPad);
  // Cover-letter overrides: looser line-height, slightly more paragraph spacing
  const COVER_LETTER_OVERRIDES = outputType === 'cover-letter' ? `
    body { line-height: 1.7; }
    p    { margin-bottom: 0.6em; }
    li   { margin-bottom: 0.3em; }
  ` : '';
  const body  = markdownToHtml(content);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <style>${BASE}${THEME[template]}${COVER_LETTER_OVERRIDES}</style>
</head>
<body>
  <div id="resume-root">${body}</div>
</body>
</html>`;
}
