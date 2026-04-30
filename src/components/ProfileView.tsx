'use client';

import type { UserProfile, ProfileSource } from '@/lib/types';
import { formatDate, getNumberColor, THIRD_PARTY_COLOR } from '@/lib/utils';
import { Calendar, MapPin, Mail, Phone, Globe, Link, Briefcase, GraduationCap, Code, Award, Languages } from 'lucide-react';
import type { CSSProperties } from 'react';

interface Props {
  profile: UserProfile;
  sources?: ProfileSource[];
}

/** Build a map of file sequence number → display name from the sources list */
function buildSourceMap(sources: ProfileSource[]): Map<number, string> {
  const map = new Map<number, string>();
  for (const s of sources) {
    const m = s.id.match(/^file::(\d+)$/);
    if (m) map.set(parseInt(m[1], 10), s.name);
  }
  return map;
}

export default function ProfileView({ profile, sources = [] }: Props) {
  const sourceMap = buildSourceMap(sources);
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-600 to-blue-700 rounded-xl p-6 text-white">
        <h2 className="text-2xl font-bold">{profile.name}</h2>
        {profile.title && <p className="text-blue-100 mt-1">{profile.title}</p>}
        <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-sm text-blue-100">
          {profile.email && (
            <span className="flex items-center gap-1">
              <Mail className="w-3.5 h-3.5" /> {profile.email}
            </span>
          )}
          {profile.phone && (
            <span className="flex items-center gap-1">
              <Phone className="w-3.5 h-3.5" /> {profile.phone}
            </span>
          )}
          {profile.location && (
            <span className="flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5" /> {profile.location}
            </span>
          )}
          {(profile.links ?? []).map((lnk, i) => (
            <a
              key={i}
              href={lnk.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 text-blue-100 hover:text-white underline underline-offset-2 transition-colors"
            >
              <Link className="w-3.5 h-3.5 shrink-0" />
              {lnk.label || lnk.url}
            </a>
          ))}
          {/* Legacy fields */}
          {!profile.links?.length && profile.linkedin && (
            <span className="flex items-center gap-1">
              <Link className="w-3.5 h-3.5" /> {profile.linkedin}
            </span>
          )}
          {!profile.links?.length && profile.website && (
            <span className="flex items-center gap-1">
              <Globe className="w-3.5 h-3.5" /> {profile.website}
            </span>
          )}
        </div>
      </div>

      {/* Summary */}
      {profile.summary && (
        <Section icon={<Briefcase className="w-4 h-4" />} title="Professional Summary">
          <p className="text-gray-700 text-sm leading-relaxed">{profile.summary}</p>
        </Section>
      )}

      {/* Experience */}
      {profile.experience.length > 0 && (
        <Section icon={<Briefcase className="w-4 h-4" />} title="Experience">
          <div className="space-y-4">
            {profile.experience.map((exp, i) => (
              <div key={i} className="border-l-2 border-blue-200 pl-4">
                <div className="flex items-start justify-between flex-wrap gap-1">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="font-semibold text-gray-900 text-sm">{exp.title}</h4>
                      <SourceBadge source={exp.source} sourceMap={sourceMap} />
                    </div>
                    <p className="text-blue-600 text-sm">{exp.company}</p>
                  </div>
                  <div className="text-right text-xs text-gray-500">
                    <div className="flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {exp.startDate} – {exp.endDate}
                    </div>
                    {exp.location && (
                      <div className="flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3" />
                        {exp.location}
                      </div>
                    )}
                  </div>
                </div>
                {exp.bullets.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {exp.bullets.map((b, j) => (
                      <li key={j} className="text-gray-600 text-sm flex gap-2">
                        <span className="text-blue-400 mt-1.5 shrink-0">•</span>
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </Section>
      )}

      {/* Education */}
      {profile.education.length > 0 && (
        <Section icon={<GraduationCap className="w-4 h-4" />} title="Education">
          <div className="space-y-3">
            {profile.education.map((edu, i) => (
              <div key={i} className="flex items-start justify-between flex-wrap gap-1">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="font-semibold text-gray-900 text-sm">
                      {edu.degree} {edu.field && `in ${edu.field}`}
                    </h4>
                    <SourceBadge source={edu.source} sourceMap={sourceMap} />
                  </div>
                  <p className="text-blue-600 text-sm">{edu.institution}</p>
                  {edu.honors && <p className="text-gray-500 text-xs mt-0.5">{edu.honors}</p>}
                </div>
                <div className="text-right text-xs text-gray-500">
                  {edu.graduationDate}
                  {edu.gpa && <div>GPA: {edu.gpa}</div>}
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}

      {/* Skills */}
      {profile.skills.length > 0 && (
        <Section icon={<Code className="w-4 h-4" />} title="Skills">
          <div className="space-y-2">
            {profile.skills.map((sg, i) => (
              <div key={i}>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    {sg.category}
                  </span>
                  <SourceBadge source={sg.source} sourceMap={sourceMap} />
                </div>
                <div className="flex flex-wrap gap-1.5 mt-1">
                  {sg.items.map((skill, j) => (
                    <span
                      key={j}
                      className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded text-xs font-medium"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}

      {/* Certifications */}
      {profile.certifications.length > 0 && (
        <Section icon={<Award className="w-4 h-4" />} title="Certifications">
          <div className="space-y-2">
            {profile.certifications.map((cert, i) => (
              <div key={i} className="flex justify-between text-sm">
                <div>
                  <span className="font-medium text-gray-900">{cert.name}</span>
                  <span className="text-gray-500"> — {cert.issuer}</span>
                </div>
                <span className="text-gray-500 text-xs">{cert.date}</span>
              </div>
            ))}
          </div>
        </Section>
      )}

      {/* Languages */}
      {profile.languages.length > 0 && (
        <Section icon={<Languages className="w-4 h-4" />} title="Languages">
          <div className="flex flex-wrap gap-2">
            {profile.languages.map((lang, i) => (
              <span
                key={i}
                className="px-3 py-1 bg-gray-100 text-gray-700 rounded-full text-sm"
              >
                {lang}
              </span>
            ))}
          </div>
        </Section>
      )}

      <p className="text-xs text-gray-400 text-right">
        Last updated: {formatDate(profile.lastUpdated)}
      </p>
    </div>
  );
}

/**
 * Parses the source string produced by the AI and renders compact colored badges.
 *
 * Formats the AI uses:
 *   "#1 (Resume)"                → one badge: #1 with palette color 1
 *   "#1, #3 (Multiple sources)"  → two badges: #1 and #3
 *   "LinkedIn" / "3rd Party"     → purple "3rd" badge
 *   "Supplementary notes"        → green "S" badge
 *   "Previously saved profile"   → hidden (not useful to show)
 *   anything else                → no badge
 *
 * All colours use inline styles so they are never purged by Tailwind.
 */
function SourceBadge({ source, sourceMap }: { source?: string; sourceMap: Map<number, string> }) {
  if (!source) return null;

  // Previously saved profile → hide (client-side restoreSources should have replaced this)
  if (/previously saved/i.test(source)) return null;

  // Third-party: LinkedIn (from extension or URL) or explicit "3rd Party" label
  if (/linkedin|3rd\s*party/i.test(source)) {
    const style: CSSProperties = {
      backgroundColor: THIRD_PARTY_COLOR.bg,
      color: THIRD_PARTY_COLOR.color,
      borderRadius: 4,
      padding: '1px 6px',
      fontSize: 11,
      fontWeight: 600,
      display: 'inline-flex',
      alignItems: 'center',
      gap: 3,
    };
    return (
      <span style={style} title="LinkedIn">
        <Link className="w-2.5 h-2.5" />
        3rd
      </span>
    );
  }

  // Supplementary notes → green "S" badge
  if (/supplementary|notes/i.test(source)) {
    const style: CSSProperties = {
      backgroundColor: '#22c55e',
      color: '#fff',
      borderRadius: 4,
      padding: '1px 6px',
      fontSize: 11,
      fontWeight: 600,
    };
    return (
      <span style={style} title="Supplementary notes">
        S
      </span>
    );
  }

  // Extract all "#N" references → numbered circular badges with palette colors
  const nums = [...source.matchAll(/#(\d+)/g)].map(m => parseInt(m[1], 10));
  if (nums.length > 0) {
    return (
      <span className="inline-flex items-center gap-0.5">
        {nums.map(n => {
          const { bg, border, color } = getNumberColor(n);
          // Look up the human-readable filename from the sources list
          const tooltip = sourceMap.get(n) ?? source;
          const style: CSSProperties = {
            backgroundColor: bg,
            border: `1.5px solid ${border}`,
            color,
            width: 20,
            height: 20,
            borderRadius: '50%',
            fontSize: '10px',
            fontWeight: 700,
          };
          return (
            <span
              key={n}
              className="inline-flex items-center justify-center"
              style={style}
              title={tooltip}
            >
              {n}
            </span>
          );
        })}
      </span>
    );
  }

  return null;
}

function Section({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5">
      <h3 className="flex items-center gap-2 font-semibold text-gray-900 mb-4 text-sm uppercase tracking-wide">
        <span className="text-blue-600">{icon}</span>
        {title}
      </h3>
      {children}
    </div>
  );
}
