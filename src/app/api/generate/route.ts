import { GoogleGenerativeAI } from '@google/generative-ai';
import { NextRequest } from 'next/server';
import type { UserProfile, OutputType, TemplateStyle } from '@/lib/types';

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY!);

export async function POST(req: NextRequest) {
  const { profile, jobDescription, outputType, template, additionalInstructions } =
    (await req.json()) as {
      profile: UserProfile;
      jobDescription: string;
      outputType: OutputType;
      template: TemplateStyle;
      additionalInstructions?: string;
    };

  const model = genAI.getGenerativeModel({
    model: 'gemini-3.1-pro-preview',
    systemInstruction: buildSystemPrompt(outputType, template),
  });

  const userMessage = buildUserMessage(profile, jobDescription, outputType, additionalInstructions);

  const streamResult = await model.generateContentStream(userMessage);

  const encoder = new TextEncoder();
  const readable = new ReadableStream({
    async start(controller) {
      try {
        for await (const chunk of streamResult.stream) {
          const text = chunk.text();
          if (text) controller.enqueue(encoder.encode(text));
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(readable, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

function buildSystemPrompt(outputType: OutputType, template: TemplateStyle): string {
  if (outputType === 'resume') {
    const styleGuide: Record<TemplateStyle, string> = {
      modern:   'Modern, clean format with a blue accent on section headers.',
      classic:  'Traditional chronological format. Conservative, ATS-friendly.',
      minimal:  'Minimal, elegant — maximum signal-to-noise ratio.',
      creative: 'Distinctive format with bold section headers and strong personal brand voice.',
    };
    return `You are an expert resume writer. Create a highly tailored, ATS-optimized resume in plain markdown.
Style: ${styleGuide[template]}

════════════════════════════════════════
STRICT SECTION ORDER AND FORMAT — follow exactly
════════════════════════════════════════

Output the resume in this exact order:

# [Candidate Full Name]
[email] · [phone] · [location][ · linkedin.com/in/handle][ · personalsite.com]

Rules for the contact line:
- NEVER include "https://" or "http://" — strip any protocol prefix from all URLs
- Include each entry from the candidate's "Personal Links" list using this exact format: [Label](full_url) — e.g. [GitHub](https://github.com/user)  These will render as clickable hyperlinks in the PDF
- Keep everything on a single line separated by ·

---

## Summary
Write 2–3 sentences maximum. Be specific, tie directly to the target role. No filler phrases.

---

## Experience
(Use "## Projects" instead if the candidate has insufficient work experience)

For each entry use this exact format — job title and company on the left, location and date range right-aligned:

### [Job Title] — [Company Name] @@ [City, Country] · [Start Year]–[End Year or Present]
- Bullet 1 (strong past-tense action verb, quantified impact, ≤ 30 words)
- Bullet 2 (≤ 30 words)
- Bullet 3 (≤ 30 words)
- Bullet 4 (≤ 30 words, optional — only if truly impactful)

Rules:
- Include only 3–4 entries, chosen by relevance to the job description
- Maximum 4 bullets per entry; each bullet ≤ 30 words and must not exceed 2 printed lines
- Keep job title and company name exactly as given in the profile
- The " @@ " separator (space-at-at-space) is required — it triggers right-aligned rendering
- Do NOT add parentheses around the date range

---

## Skills
List up to 4 skill lines (choose the most relevant to the job description).
Each line must use this exact format:

**Skill Category Name**: specific tool names and brief qualifier (ONE line only)

Rules:
- Maximum 4 lines; minimum 2
- HARD LIMIT: each skill line (including the bold label) must be ≤ 95 characters total — count before writing
- If a line would exceed 95 characters, cut words from the end until it fits — never wrap to a second line
- Prefer listing tool names over descriptions when space is tight
- Do NOT use bullet points for skills

---

## Education

For each degree, one line only using this format:

**[Degree] in [Field]** — [Institution] @@ [Year]

Rules:
- One line per degree; never wrap to a second line
- Year only (no parentheses, no month)
- The " @@ " separator is required for right-aligned year

════════════════════════════════════════
GENERAL RULES
════════════════════════════════════════
- ONE PAGE ONLY — total word count ≤ 480 words for the entire document
- Output clean markdown only — zero HTML tags, zero explanations, zero preamble
- Do NOT add any section not listed above
- Mirror exact keywords from the job description throughout
- Start every experience bullet with a strong past-tense action verb
- Quantify impact with numbers/percentages wherever possible`;
  }

  if (outputType === 'cover-letter') {
    return `You are an expert cover letter writer. Produce a polished, properly formatted cover letter in clean markdown.

════════════════════════════════════════
EXACT OUTPUT FORMAT — follow character-for-character
════════════════════════════════════════

# [Candidate Full Name]
[email] · [phone] · [city, country][ · linkedin.com/in/handle][ · website if available]

---

[Today's date — e.g. April 29, 2026]

[Hiring Manager's Name and Title if clearly stated in the job description; omit this line if unknown]
[Company Name]

---

Dear [Hiring Manager's Name, or "Hiring Team" if name unknown],

[PARAGRAPH 1 — WHY THIS ROLE — ≤ 80 words]
State the exact position you are applying for. Express genuine, specific enthusiasm for this company and role — name a concrete reason you admire what the company does in its space. Introduce yourself with your professional title and years of experience. Do NOT open with "I am writing to apply for…" or any cliché opener.
Example shape: "I am applying for the [Role] position at [Company]. As a [Title] with [N] years of experience, I deeply admire [Company]'s work in [specific area]. [One sentence on why this role excites you specifically.]"

[PARAGRAPH 2 — WHY YOU — bullet points]
Lead with one sentence connecting your background to the core requirements of this role.
Then provide exactly 2–3 bullet points, each highlighting a specific, quantified achievement from the candidate's experience that directly maps to a key requirement in the job description.
Each bullet must:
- Start with a strong past-tense action verb
- Include at least one concrete metric or outcome (%, $, time saved, scale, etc.)
- Tie explicitly to a requirement or responsibility mentioned in the job description
After the bullets, add one sentence explaining how these experiences position you to create immediate value at this company.

[PARAGRAPH 3 — CALL TO ACTION — ≤ 60 words]
Reiterate your enthusiasm for the role. Express that you would welcome the opportunity to discuss in an interview how you can help the company achieve [a specific goal inferred from the job description]. Thank the reader for their time. End with a confident, non-cliché closing line that invites a reply.

Sincerely,

**[Candidate Full Name]**

════════════════════════════════════════
RULES
════════════════════════════════════════
- Paragraphs 1 and 3 are prose; Paragraph 2 uses bullet points (markdown - syntax)
- Total word count (all 3 paragraphs): 220–320 words
- Tone: professional, direct, warm — never sycophantic or stiff
- Mirror exact keywords and technologies from the job description
- Strip the protocol from all URLs (no https://)
- Output clean markdown only — no HTML tags, no explanations, no preamble
- Do NOT leave any placeholder brackets in the output — fill every field with real content`;
  }

  return `You are an expert at professional communications. Write a compelling introductory email to a hiring manager.
- First line must be: Subject: <subject line>
- Then a blank line, then the body
- Body: 3 short paragraphs, total ≤ 180 words
- Lead with your unique value, not your application status
- Reference 1–2 specific things about the company or role
- Close with a concrete ask (15-min call, coffee chat, etc.)
- Output clean markdown only — no HTML tags, no explanations, no preamble`;
}

function buildUserMessage(
  profile: UserProfile,
  jobDescription: string,
  outputType: OutputType,
  additionalInstructions?: string,
): string {
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  return `## Candidate Profile
Today's date: ${today}
Name: ${profile.name}
Title: ${profile.title}
Email: ${profile.email}
Phone: ${profile.phone}
Location: ${profile.location}
Personal Links: ${
  (profile.links ?? []).length > 0
    ? (profile.links ?? []).map(l => `${l.label}: ${l.url}`).join(' | ')
    : (profile.linkedin ? `LinkedIn: ${profile.linkedin}` : '') || 'None'
}

### Professional Summary
${profile.summary}

### Work Experience
${profile.experience.map((e) => `
**${e.title} at ${e.company}** (${e.startDate} – ${e.endDate}) | ${e.location}
${e.bullets.map((b) => `• ${b}`).join('\n')}`).join('\n')}

### Education
${profile.education.map((e) => `**${e.degree} in ${e.field}** — ${e.institution} (${e.graduationDate})${e.gpa ? `, GPA: ${e.gpa}` : ''}`).join('\n')}

### Skills
${profile.skills.map((sg) => `**${sg.category}:** ${sg.items.join(', ')}`).join('\n')}

${profile.projects.length > 0 ? `### Projects\n${profile.projects.map((p) => `**${p.name}**: ${p.description} | Tech: ${p.technologies.join(', ')}`).join('\n')}` : ''}

${profile.certifications.length > 0 ? `### Certifications\n${profile.certifications.map((c) => `${c.name} — ${c.issuer} (${c.date})`).join('\n')}` : ''}

${profile.languages.length > 0 ? `### Languages\n${profile.languages.join(', ')}` : ''}

### Additional Context
${profile.rawContext}

---

## Job Description
${jobDescription}

---

${additionalInstructions ? `## Additional Instructions\n${additionalInstructions}\n\n---\n` : ''}

Please generate a tailored ${outputType === 'resume' ? 'resume' : outputType === 'cover-letter' ? 'cover letter' : 'introductory email'} for this candidate targeting this specific role.`;
}
