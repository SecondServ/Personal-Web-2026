import { NextRequest } from 'next/server';
import puppeteer, { type Page } from 'puppeteer';
import { BASE_FONT_PT } from '@/lib/buildPrintHtml';
import type { OutputType } from '@/lib/types';

// A4 at 96 dpi
const A4_W_PX = 794;
const A4_H_PX = 1123;

// Outer top/bottom padding in px — must match #resume-root in buildPrintHtml.ts
const PAD_TOP_PX = Math.round((8 * 96) / 25.4); // ≈ 30 px
const PAD_BOT_PX = Math.round((8 * 96) / 25.4); // ≈ 30 px

// Printable content height (what measureInner targets)
const INNER_H = A4_H_PX - PAD_TOP_PX - PAD_BOT_PX; // ≈ 1063 px

// Fixed font size for cover letters (pt) — no auto-scaling, intentional white space
const COVER_LETTER_FONT_PT = 12;

// ── Helpers ────────────────────────────────────────────────────────────────
async function measureInner(page: Page): Promise<number> {
  return page.evaluate(() => {
    const el = document.getElementById('resume-root');
    if (!el) return 0;
    const s   = getComputedStyle(el);
    const pad = parseFloat(s.paddingTop) + parseFloat(s.paddingBottom);
    return Math.round(el.scrollHeight - pad);
  });
}

async function applyFontScale(page: Page, scale: number) {
  const pt = (BASE_FONT_PT * scale).toFixed(3);
  await page.addStyleTag({
    content: `html { font-size: ${pt}pt !important; }`,
  });
}

async function applyFontPt(page: Page, pt: number) {
  await page.addStyleTag({
    content: `html { font-size: ${pt}pt !important; }`,
  });
}

export async function POST(req: NextRequest) {
  const { html, filename = 'document', outputType = 'resume' } =
    (await req.json()) as { html: string; filename?: string; outputType?: OutputType };

  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: A4_W_PX, height: A4_H_PX, deviceScaleFactor: 1 });
    await page.setContent(html, { waitUntil: 'networkidle0' });

    if (outputType === 'cover-letter') {
      // ── Cover letter: fixed font size, no fill-scaling ──────────────────
      // Natural white space is intentional — don't inflate text to fill page.
      await applyFontPt(page, COVER_LETTER_FONT_PT);

      // Safety only: if content somehow overflows, shrink just enough to fit.
      const h = await measureInner(page);
      if (h > INNER_H) {
        const safePt = COVER_LETTER_FONT_PT * ((INNER_H * 0.975) / h);
        await applyFontPt(page, safePt);
      }
    } else {
      // ── Resume / email: auto-scale to fill page ──────────────────────────
      const h0     = await measureInner(page);
      const TARGET = INNER_H * 0.97;

      let scale = h0 > 0 ? Math.min(2.6, Math.max(0.4, TARGET / h0)) : 1;
      if (Math.abs(scale - 1) > 0.005) await applyFontScale(page, scale);

      // Binary-search refinement (up to 5 iterations)
      const TOLERANCE = INNER_H * 0.015;
      let lo = 0.35;
      let hi = 2.8;

      for (let i = 0; i < 5; i++) {
        const h = await measureInner(page);
        if (h <= TARGET + TOLERANCE && h >= TARGET - TOLERANCE) break;

        if (h > INNER_H) {
          hi    = scale;
          scale = (lo + scale) / 2;
        } else if (h < TARGET - TOLERANCE) {
          lo    = scale;
          scale = (scale + hi) / 2;
        } else {
          break;
        }
        await applyFontScale(page, scale);
      }

      // Final safety: never overflow
      const hFinal = await measureInner(page);
      if (hFinal > INNER_H) {
        await applyFontScale(page, scale * ((INNER_H * 0.975) / hFinal));
      }
    }

    const pdfBuffer = await page.pdf({
      width:           `${A4_W_PX}px`,
      height:          `${A4_H_PX}px`,
      printBackground: true,
      pageRanges:      '1',
    });

    return new Response(Buffer.from(pdfBuffer), {
      headers: {
        'Content-Type':        'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}.pdf"`,
      },
    });
  } finally {
    await browser.close();
  }
}
