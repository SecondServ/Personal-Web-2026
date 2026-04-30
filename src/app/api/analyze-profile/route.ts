import { GoogleGenerativeAI, Part } from '@google/generative-ai';
import { NextRequest, NextResponse } from 'next/server';

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY!);

// Allow Chrome extension (chrome-extension://*) and the web app itself to call this route.
const CORS_HEADERS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

// Pre-flight request from the browser
export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const linkedinUrl       = formData.get('linkedinUrl')       as string | null;
    const linkedinText      = formData.get('linkedinText')      as string | null; // pre-fetched by Chrome extension
    const supplementaryText = formData.get('supplementaryText') as string | null;
    const existingProfile   = formData.get('existingProfile')   as string | null;
    const fileMetaRaw       = formData.get('fileMeta')          as string | null;
    const files             = formData.getAll('files')          as File[];

    // Parse per-file metadata: [{number, tag, name}]
    type FileMeta = { number: number; tag: string; name: string };
    const fileMeta: FileMeta[] = fileMetaRaw ? JSON.parse(fileMetaRaw) : files.map((f, i) => ({ number: i + 1, tag: 'Resume', name: f.name }));

    const parts: Part[] = [];

    parts.push({
      text: `You are a professional career consultant building a single master career profile by reconciling multiple sources of information about the same person.

The materials may include resumes from different years, a LinkedIn profile, and self-written notes. They overlap and sometimes contradict each other. Your task is to produce one unified, fully up-to-date profile.

════════════════════════════════════════
CORE PRINCIPLE: USE DATES, NOT SOURCE ORDER
════════════════════════════════════════
The order in which sources are provided to you is MEANINGLESS for determining recency.
A source is "more recent" if the DATES WRITTEN INSIDE IT are later — not because it appears later in this prompt.

To determine what is current, always read the actual dates (years/months) stated within each piece of content:
- An experience entry dated "2024–Present" is more recent than one dated "2022–2023", regardless of which file it came from.
- If two sources describe the same job but with different titles, the title associated with the LATER date range is the correct current title.
- "Present" or no end date = currently employed there.

The only exception: user-written supplementary notes are always ground truth and override everything else regardless of dates.

════════════════════════════════════════
STEP-BY-STEP MERGING PROCESS
════════════════════════════════════════
Follow these steps mentally before producing output:

STEP 1 — INVENTORY
List every experience entry found across ALL sources, noting the company, title, and date range from each source.

STEP 2 — GROUP BY EMPLOYER
Group entries that refer to the same employer. Same employer = same company name (allow for minor variations like "Google" vs "Google LLC").

STEP 3 — RESOLVE WITHIN EACH EMPLOYER GROUP
For each group:
a) If all sources show the same title → use it.
b) If sources show different titles for OVERLAPPING date ranges → the title with the LATER end date (or "Present") wins. This is a promotion; create separate entries per title/period.
c) If one source shows "Data Analyst 2021–2023" and another shows "Senior Data Analyst 2023–Present" at the same company → these are TWO separate role periods; keep both as separate entries.
d) Merge bullet points from all sources for the same role period; de-duplicate near-identical points; keep the most quantified version.

STEP 4 — CURRENT TITLE (top-level field)
Set "title" to the job title of whichever experience entry has the most recent end date or is marked "Present".

STEP 5 — SKILLS, EDUCATION, PROJECTS, CERTIFICATIONS
- Union across all sources; de-duplicate.
- For skills, prefer the phrasing from the source with the most recent dates.

STEP 6 — CONTACT INFO
Use the most specific value found across all sources (e.g., a phone number in a recent resume beats a missing phone in an older one). Supplementary notes override all.

════════════════════════════════════════
OUTPUT FORMAT
════════════════════════════════════════
Return ONLY a valid JSON object — no markdown, no explanation:
{
  "name": "",
  "title": "title from the most recent / current role",
  "email": "",
  "phone": "",
  "location": "",
  "linkedin": "",
  "website": "",
  "summary": "2-3 sentences reflecting current seniority and strengths",
  "experience": [
    {
      "company": "",
      "title": "exact title for this specific role period",
      "startDate": "MMM YYYY",
      "endDate": "MMM YYYY or Present",
      "location": "",
      "bullets": ["achievement-focused, quantified bullet points merged from all sources"],
      "source": "primary source name, e.g. 'LinkedIn', 'Resume_2023.pdf', 'Supplementary notes', or 'Multiple sources'"
    }
  ],
  "education": [
    {
      "institution": "",
      "degree": "",
      "field": "",
      "graduationDate": "MMM YYYY",
      "gpa": "",
      "honors": "",
      "source": "primary source name"
    }
  ],
  "skills": [
    {
      "category": "e.g. Programming Languages",
      "items": ["skill1", "skill2"],
      "source": "primary source name"
    }
  ],
  "projects": [
    {
      "name": "",
      "description": "",
      "technologies": [],
      "url": "",
      "source": "primary source name"
    }
  ],
  "certifications": [
    {
      "name": "",
      "issuer": "",
      "date": "MMM YYYY",
      "source": "primary source name"
    }
  ],
  "languages": ["English", "..."],
  "rawContext": "Thorough paragraph covering: current seniority, full career arc, key quantified achievements, technical depth, any promotions or title changes detected across sources, and anything notable found only in one source."
}

For the "source" field on each entry: use the exact name of the uploaded file (e.g. "Resume_2023.pdf"), "LinkedIn", "Supplementary notes", or "Multiple sources" if an entry was merged from more than one. Leave as empty string if unknown.`,
    });

    // If the user already has a saved profile, include it as the baseline.
    // We strip "source" fields before sending so the AI cannot emit the
    // meaningless "Previously saved profile" label. Source attribution for
    // carry-forward entries is restored client-side after the response arrives.
    if (existingProfile) {
      try {
        const prev = JSON.parse(existingProfile);

        // When files are being uploaded: strip ALL source labels from existingProfile.
        // The AI's only job is to mark entries that came from the new files with #N.
        // Everything left unlabelled will be treated as LinkedIn/3rd-party client-side.
        // When no files are uploaded (LinkedIn-only session): keep source labels so the
        // AI can preserve "3rd Party" etc. correctly.
        const stripAll = <T extends { source?: string }>(arr: T[]): Omit<T, 'source'>[] =>
          (arr ?? []).map(({ source: _s, ...rest }) => rest);

        const processed = files.length > 0
          ? {
              ...prev,
              experience:     stripAll(prev.experience     ?? []),
              education:      stripAll(prev.education      ?? []),
              skills:         stripAll(prev.skills         ?? []),
              projects:       stripAll(prev.projects       ?? []),
              certifications: stripAll(prev.certifications ?? []),
            }
          : prev;

        parts.push({
          text: `--- SOURCE: Previously accumulated master profile (result of all prior analyses) ---
INSTRUCTIONS FOR THIS SOURCE:
- Apply the same date-based merging rules as every other source.
- Do NOT treat this as automatically more authoritative than a newer-dated source.
- Preserve information from here that is not contradicted by more recent dated content.
- If a newer-dated source contradicts a field here, the newer-dated source wins.
${JSON.stringify(processed)}`,
        });
      } catch {
        parts.push({ text: `--- SOURCE: Previously accumulated master profile ---\n${existingProfile}` });
      }
    }

    // Tag-specific processing instructions keyed by label
    const tagInstructions: Record<string, string> = {
      'Resume':
        'Extract all information directly: work experience (titles, companies, dates, locations, achievements), skills, education, contact details, projects, certifications.',
      'Cover Letter':
        'Do NOT copy cover letter prose. Instead extract: key professional strengths implied by the narrative, positioning statements, specific achievements or skills the author chose to highlight, and any facts (companies, dates, roles) not present in other sources.',
      'Performance Review':
        'This is a performance review — content is specific to one review period. Extract quantified achievements and specific impacts, then GENERALISE them into transferable capabilities and strengths (e.g. "exceeded Q3 OKR by 40%" → strong execution on data-driven targets). Do not treat review-period dates as employment dates.',
      'Certificate':
        'Extract certification name, issuing organisation, and date only.',
    };
    const defaultInstruction = 'Analyse and extract all relevant professional information.';

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const meta = fileMeta[i] ?? { number: i + 1, tag: 'Resume', name: file.name };
      const instruction = tagInstructions[meta.tag] ?? defaultInstruction;

      const arrayBuffer = await file.arrayBuffer();
      const base64 = Buffer.from(arrayBuffer).toString('base64');
      const mimeType = (file.type || 'application/pdf') as string;

      parts.push({
        text: `--- SOURCE #${meta.number}: "${meta.name}" — Type: ${meta.tag} ---
Processing instruction: ${instruction}`,
      });
      parts.push({ inlineData: { data: base64, mimeType } });
    }

    if (linkedinUrl) {
      // If the Chrome extension already supplied the page text, use it directly.
      // Otherwise attempt a server-side fetch (usually hits an auth wall).
      let resolvedLinkedinText: string | null = linkedinText ?? null;

      if (!resolvedLinkedinText) try {
        const ctrl    = new AbortController();
        const timer   = setTimeout(() => ctrl.abort(), 10_000);
        const resp    = await fetch(linkedinUrl, {
          signal:  ctrl.signal,
          headers: {
            'User-Agent':      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'Accept':          'text/html,application/xhtml+xml',
            'Accept-Language': 'en-US,en;q=0.9',
          },
        });
        clearTimeout(timer);

        const html = await resp.text();
        const text = html
          .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
          .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/&nbsp;/g, ' ')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/\s{3,}/g, '\n')
          .trim();

        // Detect login/auth walls (LinkedIn, etc.)
        const isAuthWall = /sign in|log in|join now|authwall|checkpoint/i.test(text.slice(0, 800));

        if (!isAuthWall && text.length > 300) {
          resolvedLinkedinText = text.slice(0, 8_000);
        }
      } catch {
        // Network error or timeout — silently fall back
      }

      if (resolvedLinkedinText) {
        parts.push({
          text: `--- SOURCE: 3rd Party / LinkedIn (reflects current role and title — high authority) — ${linkedinUrl} ---\n${resolvedLinkedinText}`,
        });
      } else {
        parts.push({
          text: `--- SOURCE: 3rd Party / LinkedIn URL (content unavailable — store as linkedin field value) ---\n${linkedinUrl}`,
        });
      }
    }

    if (supplementaryText) {
      parts.push({
        text: `--- SOURCE: Supplementary notes (user-written — highest authority, treat as ground truth) ---\n${supplementaryText}`,
      });
    }

    // Tell the AI how to format source references in the output JSON
    const sourceInstruction = files.length > 0
      ? `IMPORTANT — source field rules for the output JSON:

Uploaded files are the only new sources this session. For EACH entry in the output:
- If its content appears in one of the uploaded files → set source to "#N (Tag)" e.g. "#1 (Resume)", "#2 (Performance Review)"
- If it appears in multiple uploaded files → "#1, #3 (Multiple sources)"
- If it does NOT appear in any uploaded file (carried forward from existing profile only) → leave source as "" (empty string)

Do NOT use "3rd Party", "LinkedIn", "Previously saved profile", or any other label. Only "#N (Tag)" or "".`
      : `IMPORTANT — source field rules for the output JSON:

1. Every entry in the existing profile already has a source label ("#N (Resume)", "3rd Party", etc.). Copy it to the output EXACTLY — do not change it.
2. If an entry is new or significantly augmented by the supplementary notes, set source to "Supplementary notes".
3. Never use "Previously saved profile".`;

    parts.push({ text: sourceInstruction });

    const model = genAI.getGenerativeModel({ model: 'gemini-3.1-pro-preview' });
    const result = await model.generateContent(parts);
    const responseText = result.response.text();

    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('No JSON found in response');

    const profile = JSON.parse(jsonMatch[0]);
    profile.lastUpdated = new Date().toISOString();

    return NextResponse.json({ profile }, { headers: CORS_HEADERS });
  } catch (err) {
    console.error('analyze-profile error:', err);
    return NextResponse.json({ error: String(err) }, { status: 500, headers: CORS_HEADERS });
  }
}
