import { GoogleGenerativeAI } from '@google/generative-ai';
import { NextRequest, NextResponse } from 'next/server';
import type { UserProfile } from '@/lib/types';

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY!);

const CORS_HEADERS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export interface ScoreResult {
  contentScore:       number;   // 0–30
  requirementsScore:  number;   // 0–70
  totalScore:         number;   // 0–100
  unmetRequirements:  string[]; // list of hard requirements the candidate doesn't meet
  contentReasoning:   string;   // 1–2 sentence explanation of content score
  verdict:            "Don't miss out" | 'Recommend' | 'Probably' | 'Do not waste your time';
}

export async function POST(req: NextRequest) {
  try {
    const { profile, jobDescription } = (await req.json()) as {
      profile: UserProfile;
      jobDescription: string;
    };

    if (!profile || !jobDescription) {
      return NextResponse.json({ error: 'Missing profile or jobDescription' }, { status: 400, headers: CORS_HEADERS });
    }

    const model = genAI.getGenerativeModel({
      model: 'gemini-3.1-pro-preview',
      systemInstruction: SYSTEM_PROMPT,
    });

    const userMessage = buildUserMessage(profile, jobDescription);
    const result = await model.generateContent(userMessage);
    const raw = result.response.text();

    // Strip markdown code fences if the model wrapped the JSON
    const text = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/i, '').trim();

    let parsed: Omit<ScoreResult, 'verdict'> & { verdict?: string };
    try {
      parsed = JSON.parse(text);
    } catch {
      return NextResponse.json({ error: 'AI returned invalid JSON', raw }, { status: 500, headers: CORS_HEADERS });
    }

    // Clamp scores to valid ranges
    const contentScore      = Math.max(0, Math.min(30, Math.round(parsed.contentScore ?? 0)));
    const requirementsScore = Math.max(0, Math.min(70, Math.round(parsed.requirementsScore ?? 0)));
    const totalScore        = contentScore + requirementsScore;

    const verdict: ScoreResult['verdict'] =
      totalScore >= 95 ? "Don't miss out" :
      totalScore >= 90 ? 'Recommend' :
      totalScore >= 70 ? 'Probably' :
      'Do not waste your time';

    const score: ScoreResult = {
      contentScore,
      requirementsScore,
      totalScore,
      unmetRequirements: Array.isArray(parsed.unmetRequirements) ? parsed.unmetRequirements : [],
      contentReasoning:  parsed.contentReasoning ?? '',
      verdict,
    };

    return NextResponse.json(score, { headers: CORS_HEADERS });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500, headers: CORS_HEADERS });
  }
}

// ── Prompts ────────────────────────────────────────────────
const SYSTEM_PROMPT = `You are an expert recruiter and career advisor. Your task is to score how well a candidate's profile matches a job description.

You MUST return valid JSON only — no markdown fences, no explanation outside the JSON object.

SCORING RULES
═══════════════════════════════════════

1. contentScore  (integer, 0–30)
   Compare the candidate's actual work EXPERIENCE and PROJECTS against the "What you will do" / responsibilities section of the job description.
   - 27–30: near-perfect overlap in domain, tools, and scope of work
   - 20–26: strong overlap, minor gaps
   - 12–19: partial overlap, some relevant experience
   - 5–11:  limited overlap
   - 0–4:   very little or no relevant experience

2. requirementsScore  (integer, 0–70)
   Evaluate HARD requirements only (mandatory years of experience, required degrees, specific certifications, explicitly required technologies).
   Start at 70:
   - 0 hard requirements unmet → 70
   - 1 hard requirement unmet  → 45  (−25)
   - 2 hard requirements unmet → 20  (−50 total)
   - 3 or more unmet           →  0  (−70 total)
   Do NOT count "nice to have", "preferred", or "bonus" items as hard requirements.

   YEARS OF EXPERIENCE: The candidate profile states their total years and per-role durations explicitly. Trust those numbers. "4+ years", "4 years minimum", "at least 4 years" are all MET if the candidate has ≥ 4 years. Never mark a years requirement as unmet unless the candidate's total is clearly below the threshold.

3. unmetRequirements (array of strings)
   List each hard requirement the candidate does NOT meet, one short phrase per item (e.g. "5+ years Java", "PhD required").
   Empty array [] if all requirements are met.

4. contentReasoning (string)
   1–2 sentences explaining the contentScore. Be specific — name the overlapping domains/tools and any key gaps.

RETURN FORMAT (strict JSON, exactly these four keys, no extras):
{
  "contentScore": <integer 0–30>,
  "requirementsScore": <integer 0–70>,
  "unmetRequirements": ["...", "..."],
  "contentReasoning": "..."
}`;

// ── Date helpers ───────────────────────────────────────────
/** Parse a freeform date string like "Jan 2020", "2020", "03/2021", "2021-03" → Date | null */
function parseFlexDate(raw: string): Date | null {
  if (!raw) return null;
  const s = raw.trim();
  if (/^present$/i.test(s)) return new Date();

  // "Jan 2020" / "January 2020"
  const monthYear = s.match(/^([A-Za-z]+)\s+(\d{4})$/);
  if (monthYear) {
    const d = new Date(`${monthYear[1]} 1, ${monthYear[2]}`);
    return isNaN(d.getTime()) ? null : d;
  }
  // "2020-01" or "01/2020" or "2020/01"
  const parts = s.match(/^(\d{4})[-/](\d{1,2})$/) || s.match(/^(\d{1,2})[-/](\d{4})$/);
  if (parts) {
    const [, a, b] = parts;
    const year  = a.length === 4 ? a : b;
    const month = a.length === 4 ? b : a;
    const d = new Date(Number(year), Number(month) - 1);
    return isNaN(d.getTime()) ? null : d;
  }
  // Plain year "2020"
  if (/^\d{4}$/.test(s)) return new Date(Number(s), 0);

  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

/** Total professional experience in whole years (non-overlapping, rounded down) */
function totalExperienceYears(experience: UserProfile['experience']): number {
  let totalDays = 0;
  for (const e of experience) {
    const start = parseFlexDate(e.startDate);
    const end   = parseFlexDate(e.endDate) ?? new Date();
    if (!start) continue;
    const days = (end.getTime() - start.getTime()) / 86_400_000;
    if (days > 0) totalDays += days;
  }
  return Math.floor(totalDays / 365.25);
}

function buildUserMessage(profile: UserProfile, jobDescription: string): string {
  const totalYears = totalExperienceYears(profile.experience);

  const expSummary = profile.experience
    .map(e => {
      const start = parseFlexDate(e.startDate);
      const end   = parseFlexDate(e.endDate) ?? new Date();
      const yrs   = start ? Math.floor((end.getTime() - start.getTime()) / (365.25 * 86_400_000)) : null;
      const dur   = yrs !== null ? ` [${yrs} yr${yrs !== 1 ? 's' : ''}]` : '';
      const bullets = e.bullets.map(b => `  • ${b}`).join('\n');
      return `- ${e.title} at ${e.company} (${e.startDate}–${e.endDate}${dur})\n${bullets}`;
    })
    .join('\n');

  const eduSummary = profile.education
    .map(e => `- ${e.degree} in ${e.field}, ${e.institution} (${e.graduationDate})`)
    .join('\n');

  const skillSummary = profile.skills
    .map(sg => `${sg.category}: ${sg.items.join(', ')}`)
    .join('\n');

  const projSummary = (profile.projects ?? [])
    .map(p => `- ${p.name}: ${p.technologies.join(', ')}`)
    .join('\n');

  const certSummary = (profile.certifications ?? [])
    .map(c => `- ${c.name} (${c.issuer})`)
    .join('\n');

  return `## CANDIDATE PROFILE

Name: ${profile.name}
Title: ${profile.title}
Total professional experience: ${totalYears} year${totalYears !== 1 ? 's' : ''} (calculated from dates below)

IMPORTANT: When evaluating years-of-experience requirements, use the calculated total above and the per-role durations shown in brackets. A requirement of "4+ years" or "4 years minimum" is MET if the candidate has ≥ 4 years total. Do NOT mark it as unmet unless the candidate clearly falls short.

### Professional Summary
${profile.summary || '(none)'}

### Work Experience (ALL roles — evaluate the complete history)
${expSummary || '(none)'}

### Education
${eduSummary || '(none)'}

### Skills
${skillSummary || '(none)'}

${projSummary ? `### Projects\n${projSummary}\n` : ''}
${certSummary ? `### Certifications\n${certSummary}\n` : ''}
${profile.languages?.length ? `### Languages\n${profile.languages.join(', ')}\n` : ''}
${profile.rawContext ? `### Additional Context (from uploaded resumes and documents)\n${profile.rawContext.slice(0, 3000)}\n` : ''}

---

## JOB DESCRIPTION
${jobDescription.slice(0, 8000)}`;
}
