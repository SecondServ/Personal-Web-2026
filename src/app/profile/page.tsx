'use client';

import { useState, useEffect, useRef } from 'react';
import FileUpload from '@/components/FileUpload';
import ProfileView from '@/components/ProfileView';
import ProfileEditor from '@/components/ProfileEditor';
import { saveProfile, loadProfile, clearProfile, loadProfileSources, mergeAndSaveSources } from '@/lib/storage';
import type { UserProfile, ProfileSource, TaggedFile, ProfileLink } from '@/lib/types';
import { Loader2, RefreshCw, Trash2, CheckCircle, Link as LinkIcon, FileText, AlignLeft, Clock, Pencil, Plus, X } from 'lucide-react';

// ── Client-side source attribution ────────────────────────────────────────────
// AI is unreliable at tracking which source each entry came from, so we handle
// it entirely here. Rules:
//   1. AI said "3rd Party" or "Supplementary notes" → trust it, keep as-is.
//   2. Anything else (empty, "Previously saved profile", wrong #N, …):
//      a. Find matching entry in previous profile → restore its source label.
//      b. No match in previous profile (new entry) → assign this session's file source.

function assignSources(
  next: UserProfile,
  prev: UserProfile | null,
  sessionFiles: TaggedFile[],
): UserProfile {
  const hasFiles = sessionFiles.length > 0;

  if (!hasFiles) {
    // No-file session (LinkedIn import, supplementary text, or re-analysis only).
    // The AI should preserve existing labels, but it sometimes changes "#N" to
    // "3rd Party" or "". Always prefer the prev profile's label unless the AI
    // correctly identified new content as "Supplementary notes".
    const norm = (s: string) => s.toLowerCase().trim();
    const restore = <T extends { source?: string }>(entry: T, prevArr: T[], matchFn: (p: T) => boolean): T => {
      // Keep if AI correctly tagged as supplementary notes (new content this session)
      if (/supplementary|notes/i.test(entry.source ?? '')) return entry;

      // Restore from prev if there's a real label there — don't trust AI to preserve "#N"
      const prevSource = prevArr.find(matchFn)?.source ?? '';
      const prevIsReal = !!prevSource && !/previously saved/i.test(prevSource);
      if (prevIsReal) return { ...entry, source: prevSource };

      // No prev label: keep whatever AI gave (e.g. "3rd Party" for LinkedIn import)
      return entry;
    };
    return {
      ...next,
      experience:     next.experience.map(e => restore(e, prev?.experience ?? [],        p => norm(p.company) === norm(e.company) && norm(p.title) === norm(e.title))),
      education:      next.education.map(e => restore(e, prev?.education ?? [],          p => norm(p.institution) === norm(e.institution))),
      skills:         next.skills.map(e => restore(e, prev?.skills ?? [],                p => norm(p.category) === norm(e.category))),
      projects:       next.projects.map(e => restore(e, prev?.projects ?? [],            p => norm(p.name) === norm(e.name))),
      certifications: next.certifications.map(e => restore(e, prev?.certifications ?? [], p => norm(p.name) === norm(e.name))),
    };
  }

  // File-upload session.
  // AI labels entries from new files with "#N (Tag)", leaves everything else blank.
  // For blank entries: restore from prev profile first (preserves "#1 (Resume)" etc.),
  // fall back to "3rd Party" only if there's no prior label (i.e. came from LinkedIn).
  const norm = (s: string) => s.toLowerCase().trim();

  function fillFromPrev<T extends { source?: string }>(
    entry: T,
    prevArr: T[],
    matchFn: (p: T) => boolean,
  ): T {
    if (entry.source) return entry; // AI assigned a real label → keep it

    const prevSource = prevArr.find(matchFn)?.source ?? '';
    const prevIsReal = !!prevSource && !/previously saved/i.test(prevSource);
    // Restore previous label (e.g. "#1 (Resume)" or "3rd Party") or default to "3rd Party"
    return { ...entry, source: prevIsReal ? prevSource : '3rd Party' };
  }

  return {
    ...next,
    experience: next.experience.map(e =>
      fillFromPrev(e, prev?.experience ?? [], p =>
        norm(p.company) === norm(e.company) && norm(p.title) === norm(e.title))),
    education: next.education.map(e =>
      fillFromPrev(e, prev?.education ?? [], p =>
        norm(p.institution) === norm(e.institution))),
    skills: next.skills.map(e =>
      fillFromPrev(e, prev?.skills ?? [], p =>
        norm(p.category) === norm(e.category))),
    projects: next.projects.map(e =>
      fillFromPrev(e, prev?.projects ?? [], p =>
        norm(p.name) === norm(e.name))),
    certifications: next.certifications.map(e =>
      fillFromPrev(e, prev?.certifications ?? [], p =>
        norm(p.name) === norm(e.name))),
  };
}

export default function ProfilePage() {
  const [files, setFiles] = useState<TaggedFile[]>([]);
  const [linkedinUrl] = useState('');               // kept for extension compat, not shown in UI
  const [supplementaryText, setSupplementaryText] = useState('');
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [sources, setSources] = useState<ProfileSource[]>([]);
  const [editMode, setEditMode] = useState(false);
  const [links, setLinks] = useState<ProfileLink[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const fileCounter = useRef(0);   // stable across removes; gives each file a unique number
  const nextNumber = () => { fileCounter.current += 1; return fileCounter.current; };

  useEffect(() => {
    const p = loadProfile();
    setProfile(p);
    setLinks(p?.links ?? []);
    setSources(loadProfileSources());

    // Re-read when the Chrome extension syncs a new profile into localStorage
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'resume_app_profile') {
        const updated = loadProfile();
        setProfile(updated);
        setLinks(updated?.links ?? []);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Save links immediately into the profile whenever they change
  const updateLinks = (newLinks: ProfileLink[]) => {
    setLinks(newLinks);
    if (profile) {
      const updated = { ...profile, links: newLinks };
      saveProfile(updated);
      setProfile(updated);
    }
  };

  const handleAnalyze = async () => {
    if (!files.length && !linkedinUrl && !supplementaryText) {
      setError('Please provide at least one source: files, LinkedIn URL, or text.');
      return;
    }
    // Only validate / send files that haven't been analyzed yet
    const newFiles = files.filter(f => !f.analyzed);
    const untagged = newFiles.filter(f => !f.tag.trim());
    if (untagged.length > 0) {
      setError(`Please add a label to file${untagged.length > 1 ? 's' : ''}: ${untagged.map(f => `#${f.number} ${f.file.name}`).join(', ')}`);
      return;
    }
    if (!newFiles.length && !linkedinUrl && !supplementaryText) {
      setError('Please provide at least one source: new files, LinkedIn URL, or text.');
      return;
    }
    setLoading(true);
    setError('');
    setSuccess(false);

    try {
      const formData = new FormData();
      for (const tf of newFiles) {
        formData.append('files', tf.file);
      }
      // Send tags as JSON: [{number, tag, name}]
      const fileMeta = newFiles.map(tf => ({ number: tf.number, tag: tf.tag, name: tf.file.name }));
      formData.append('fileMeta', JSON.stringify(fileMeta));

      if (linkedinUrl) formData.append('linkedinUrl', linkedinUrl);
      if (supplementaryText) formData.append('supplementaryText', supplementaryText);
      // Always include the existing profile so previous analyses are never lost
      if (profile) formData.append('existingProfile', JSON.stringify(profile));

      const res = await fetch('/api/analyze-profile', {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Analysis failed');
      }

      const { profile: rawProfile } = await res.json();
      // Assign source labels client-side — don't rely on AI for bookkeeping.
      const newProfile = assignSources(rawProfile, profile, newFiles);
      // Preserve user-defined links across re-analyses
      newProfile.links = links.length > 0 ? links : (newProfile.links ?? []);
      saveProfile(newProfile);
      setProfile(newProfile);

      // Mark newly-analyzed files as analyzed (keep them in the list)
      setFiles(prev => prev.map(f => f.analyzed ? f : { ...f, analyzed: true }));

      // Build the source list for this submission and merge with existing
      const now = new Date().toISOString();
      const incoming: ProfileSource[] = [
        ...newFiles.map((tf) => ({
          id:      `file::${tf.number}`,
          type:    'file' as const,
          name:    `#${tf.number} — ${tf.tag} (${tf.file.name})`,
          addedAt: now,
        })),
        ...(linkedinUrl ? [{ id: `linkedin::${linkedinUrl}`, type: 'linkedin' as const, name: linkedinUrl, addedAt: now }] : []),
        ...(supplementaryText.trim() ? [{ id: 'text::supplementary', type: 'text' as const, name: 'Supplementary notes', addedAt: now }] : []),
      ];
      const merged = mergeAndSaveSources(incoming);
      setSources(merged);

      setSuccess(true);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  const handleClear = () => {
    clearProfile();           // also clears sources (see storage.ts)
    setProfile(null);
    setSources([]);
    setSuccess(false);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">My Profile</h1>
        <p className="text-gray-600 mt-1 text-sm">
          Upload your materials so AI can understand your experience and strengths.
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-8">
        {/* Left: Input Panel */}
        <div className="space-y-6">
          {/* File Upload */}
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h2 className="font-semibold text-gray-900 mb-4">Upload Materials</h2>
            <FileUpload files={files} onChange={setFiles} nextNumber={nextNumber} />
            <p className="text-xs text-gray-500 mt-2">
              Supports: PDF resume/CV, cover letters, performance reviews, certificates, LinkedIn export
            </p>
          </div>

          {/* Personal Links */}
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h2 className="font-semibold text-gray-900 mb-1">Personal Links</h2>
            <p className="text-xs text-gray-500 mb-4">
              Add your LinkedIn, GitHub, portfolio, or any other URLs. They will appear as clickable links in your resume and cover letter.
            </p>
            <div className="space-y-2">
              {links.map((link, i) => (
                <div key={i} className="flex gap-2 items-center">
                  <input
                    type="text"
                    value={link.label}
                    onChange={e => {
                      const updated = links.map((l, j) => j === i ? { ...l, label: e.target.value } : l);
                      updateLinks(updated);
                    }}
                    placeholder="Label (e.g. GitHub)"
                    className="w-28 shrink-0 px-2.5 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <div className="relative flex-1">
                    <LinkIcon className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                    <input
                      type="url"
                      value={link.url}
                      onChange={e => {
                        const updated = links.map((l, j) => j === i ? { ...l, url: e.target.value } : l);
                        updateLinks(updated);
                      }}
                      placeholder="https://..."
                      className="w-full pl-8 pr-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <button
                    onClick={() => updateLinks(links.filter((_, j) => j !== i))}
                    className="text-gray-400 hover:text-red-500 transition-colors shrink-0"
                    title="Remove"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
            <button
              onClick={() => updateLinks([...links, { label: '', url: '' }])}
              className="mt-3 inline-flex items-center gap-1.5 text-sm text-blue-600 hover:text-blue-700 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add link
            </button>
          </div>

          {/* Supplementary Text */}
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h2 className="font-semibold text-gray-900 mb-3">Supplementary Information</h2>
            <textarea
              value={supplementaryText}
              onChange={(e) => setSupplementaryText(e.target.value)}
              rows={6}
              placeholder="Paste any additional info: self-evaluation, performance reviews, project descriptions, LinkedIn About section, key achievements you want highlighted..."
              className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
          </div>

          {/* Error */}
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-3">
            <button
              onClick={handleAnalyze}
              disabled={loading}
              className="flex-1 inline-flex items-center justify-center gap-2 bg-blue-600 text-white rounded-lg px-4 py-2.5 font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Analyzing...
                </>
              ) : profile ? (
                <>
                  <RefreshCw className="w-4 h-4" />
                  Re-analyze & Update
                </>
              ) : (
                'Analyze & Build Profile'
              )}
            </button>

            {profile && (
              <button
                onClick={handleClear}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-red-200 text-red-600 rounded-lg text-sm hover:bg-red-50 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                Clear
              </button>
            )}
          </div>

          {success && (
            <div className="flex items-center gap-2 text-green-700 text-sm bg-green-50 border border-green-200 rounded-lg p-3">
              <CheckCircle className="w-4 h-4" />
              Profile saved! You can now generate tailored resumes.
            </div>
          )}

          {/* Sources panel */}
          {sources.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-4">
              <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
                Sources included in profile
              </h2>
              <ul className="space-y-2">
                {sources.map((src) => (
                  <li key={src.id} className="flex items-start gap-2.5">
                    <span className="mt-0.5 shrink-0">
                      {src.type === 'linkedin' && <LinkIcon className="w-3.5 h-3.5 text-blue-500" />}
                      {src.type === 'file'     && <FileText  className="w-3.5 h-3.5 text-gray-400" />}
                      {src.type === 'text'     && <AlignLeft className="w-3.5 h-3.5 text-gray-400" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-gray-700 truncate">{src.name}</p>
                      <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
                        <Clock className="w-3 h-3" />
                        {new Date(src.addedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Right: Profile Preview / Editor */}
        <div>
          {profile ? (
            editMode ? (
              <ProfileEditor
                profile={profile}
                onSave={(updated) => {
                  saveProfile(updated);
                  setProfile(updated);
                  setEditMode(false);
                }}
                onCancel={() => setEditMode(false)}
              />
            ) : (
              <div>
                <div className="flex justify-end mb-3">
                  <button
                    onClick={() => setEditMode(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit Profile
                  </button>
                </div>
                <ProfileView profile={profile} sources={sources} />
              </div>
            )
          ) : (
            <div className="flex flex-col items-center justify-center h-80 bg-white rounded-xl border-2 border-dashed border-gray-200 text-gray-400">
              <p className="font-medium text-gray-500">No profile yet</p>
              <p className="text-sm mt-1">Upload materials and click analyze to get started</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
