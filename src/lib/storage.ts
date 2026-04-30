import type { UserProfile, GeneratedDocument, ProfileSource, PdfFilenameSettings } from './types';

const PROFILE_KEY   = 'resume_app_profile';
const DOCUMENTS_KEY = 'resume_app_documents';
const SOURCES_KEY   = 'resume_app_sources';

export function saveProfile(profile: UserProfile): void {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}

export function loadProfile(): UserProfile | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(PROFILE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as UserProfile;
  } catch {
    return null;
  }
}

export function clearProfile(): void {
  localStorage.removeItem(PROFILE_KEY);
  localStorage.removeItem(SOURCES_KEY);
}

// ── Profile sources ────────────────────────────────────────────────────────────

export function loadProfileSources(): ProfileSource[] {
  if (typeof window === 'undefined') return [];
  try { return JSON.parse(localStorage.getItem(SOURCES_KEY) ?? '[]'); } catch { return []; }
}

export function mergeAndSaveSources(incoming: ProfileSource[]): ProfileSource[] {
  const existing = loadProfileSources();
  const map = new Map(existing.map((s) => [s.id, s]));
  for (const src of incoming) map.set(src.id, src);   // upsert by id
  const merged = [...map.values()].sort(
    (a, b) => new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime(),
  );
  localStorage.setItem(SOURCES_KEY, JSON.stringify(merged));
  return merged;
}

export function saveDocument(doc: GeneratedDocument): void {
  const docs = loadDocuments();
  const existing = docs.findIndex((d) => d.id === doc.id);
  if (existing >= 0) {
    docs[existing] = doc;
  } else {
    docs.unshift(doc);
  }
  localStorage.setItem(DOCUMENTS_KEY, JSON.stringify(docs.slice(0, 20)));
}

export function loadDocuments(): GeneratedDocument[] {
  if (typeof window === 'undefined') return [];
  const raw = localStorage.getItem(DOCUMENTS_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as GeneratedDocument[];
  } catch {
    return [];
  }
}

export function deleteDocument(id: string): void {
  const docs = loadDocuments().filter((d) => d.id !== id);
  localStorage.setItem(DOCUMENTS_KEY, JSON.stringify(docs));
}

// ── PDF filename settings ──────────────────────────────────────────────────────

const PDF_SETTINGS_KEY = 'resume_pdf_filename_settings';

const DEFAULT_PDF_SETTINGS: PdfFilenameSettings = {
  includeType:      true,
  includeCompany:   true,
  includeJobTitle:  true,
  includeFirstName: true,
  includeDate:      true,
};

export function loadPdfFilenameSettings(): PdfFilenameSettings {
  if (typeof window === 'undefined') return DEFAULT_PDF_SETTINGS;
  try {
    const raw = localStorage.getItem(PDF_SETTINGS_KEY);
    return raw ? { ...DEFAULT_PDF_SETTINGS, ...JSON.parse(raw) } : DEFAULT_PDF_SETTINGS;
  } catch {
    return DEFAULT_PDF_SETTINGS;
  }
}

export function savePdfFilenameSettings(settings: PdfFilenameSettings): void {
  localStorage.setItem(PDF_SETTINGS_KEY, JSON.stringify(settings));
}
