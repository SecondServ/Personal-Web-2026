import { GoogleGenerativeAI } from '@google/generative-ai';
import { NextRequest } from 'next/server';
import type { UserProfile } from '@/lib/types';

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY!);

function buildProfileContext(profile: UserProfile): string {
  const exp = profile.experience
    .map(
      (e) =>
        `  - ${e.title} @ ${e.company} (${e.startDate} – ${e.endDate}, ${e.location})\n` +
        e.bullets.map((b) => `      • ${b}`).join('\n'),
    )
    .join('\n');

  const edu = profile.education
    .map((e) => `  - ${e.degree} in ${e.field}, ${e.institution} (${e.graduationDate})`)
    .join('\n');

  const skills = profile.skills
    .map((s) => `  - ${s.category}: ${s.items.join(', ')}`)
    .join('\n');

  const projects = profile.projects.length
    ? profile.projects
        .map((p) => `  - ${p.name}: ${p.description} [${p.technologies.join(', ')}]`)
        .join('\n')
    : '  (none)';

  return `
Name:     ${profile.name}
Title:    ${profile.title}
Location: ${profile.location}
Email:    ${profile.email}
LinkedIn: ${profile.linkedin || '—'}
Website:  ${profile.website || '—'}

EXPERIENCE (all roles, newest first):
${exp}

EDUCATION:
${edu}

SKILLS:
${skills}

PROJECTS:
${projects}

SUMMARY (background context):
${profile.rawContext}
`.trim();
}

export async function POST(req: NextRequest) {
  const { content, instruction, outputType, profile } =
    (await req.json()) as {
      content:     string;
      instruction: string;
      outputType:  string;
      profile?:    UserProfile;
    };

  const profileSection = profile
    ? `## User's Master Profile (ground truth — use this as the authoritative source of facts)\n${buildProfileContext(profile)}`
    : '';

  const systemInstruction = `You are an expert resume and cover letter editor.
${profile ? `
You have access to the user's complete career profile (see the master profile section in each request).
This profile is the single source of truth for ALL factual content:
- real job titles, company names, dates, and locations
- actual bullet-point achievements
- real skills, projects, certifications

Rules:
- When the user asks to ADD or REPLACE a section/experience, pull real data from the profile — never invent placeholder text like "[Company]" or "[Year]".
- When the user asks to add an experience they mention by name (e.g. "add my time at Acme"), find it in the profile and write it properly.
- When the user asks for stylistic changes (tone, conciseness, action verbs), apply them to the existing text without fabricating new facts.
- If the user asks for something genuinely not in the profile (e.g. "add a hobby section"), you may write it but note it is not profile-sourced.
- Always respect the one-page resume format rules: ≤ 30-word bullets, @@ for right-aligned dates, ## section headers.
` : ''}
Return the complete updated document in clean markdown only — no explanations, no preamble.`;

  const model = genAI.getGenerativeModel({
    model: 'gemini-3.1-pro-preview',
    systemInstruction,
  });

  const userMessage = [
    profileSection,
    `## Current document (${outputType}):`,
    content,
    `## Edit instruction:`,
    instruction,
    `Return the complete updated document:`,
  ]
    .filter(Boolean)
    .join('\n\n');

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
