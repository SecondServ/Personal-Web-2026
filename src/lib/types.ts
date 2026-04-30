export interface WorkExperience {
  company: string;
  title: string;
  startDate: string;
  endDate: string;
  location: string;
  bullets: string[];
  source?: string;       // e.g. "LinkedIn", "Resume_2023.pdf", "Supplementary notes"
}

export interface Education {
  institution: string;
  degree: string;
  field: string;
  graduationDate: string;
  gpa?: string;
  honors?: string;
  source?: string;
}

export interface SkillGroup {
  category: string;
  items: string[];
  source?: string;
}

export interface Project {
  name: string;
  description: string;
  technologies: string[];
  url?: string;
  source?: string;
}

export interface Certification {
  name: string;
  issuer: string;
  date: string;
  source?: string;
}

export interface ProfileLink {
  label: string;   // display name, e.g. "GitHub", "Portfolio", "LinkedIn"
  url:   string;   // full URL, e.g. "https://github.com/username"
}

export interface UserProfile {
  name: string;
  title: string;
  email: string;
  phone: string;
  location: string;
  linkedin?: string;   // legacy — kept for backwards compat
  website?: string;    // legacy — kept for backwards compat
  links?: ProfileLink[]; // new: user-defined labelled links
  summary: string;
  experience: WorkExperience[];
  education: Education[];
  skills: SkillGroup[];
  projects: Project[];
  certifications: Certification[];
  languages: string[];
  rawContext: string;
  lastUpdated: string;
}

export interface GeneratedDocument {
  id: string;
  type: 'resume' | 'cover-letter' | 'email';
  content: string;
  jobTitle: string;
  company: string;
  template: TemplateStyle;
  createdAt: string;
  // User-editable metadata
  customTitle?: string;    // display name (falls back to jobTitle)
  tags?: string[];         // up to 3 user-defined labels
  description?: string;    // free-form note for organisation
  // Job context (stored at generation time for the hover preview)
  jobDescription?: string;    // truncated JD used to generate this document
  jobLocation?: string;       // city/remote from the imported job
  jobCompanyDomain?: string;  // e.g. "discord.com" — used to fetch company logo
}

export type TemplateStyle = 'modern' | 'classic' | 'minimal' | 'creative';

export const DEFAULT_FILE_TAGS = ['Resume', 'Cover Letter', 'Performance Review', 'Certificate'] as const;
export type DefaultFileTag = typeof DEFAULT_FILE_TAGS[number];

export interface TaggedFile {
  file:     File;
  number:   number;   // stable ever-incrementing index across all sessions
  tag:      string;   // one of DEFAULT_FILE_TAGS or a custom string
  analyzed: boolean;  // true once this file has been included in an analysis run
}

export type OutputType = 'resume' | 'cover-letter' | 'email';

export interface PdfFilenameSettings {
  includeType:      boolean;   // e.g. "resume"
  includeCompany:   boolean;   // e.g. "discord"
  includeJobTitle:  boolean;   // e.g. "software-engineer"
  includeFirstName: boolean;   // e.g. "hector"
  includeDate:      boolean;   // e.g. "2026-04-29"
}

export interface ProfileSource {
  id: string;                              // stable key for deduplication
  type: 'file' | 'linkedin' | 'text';
  name: string;                            // filename, URL, or "Supplementary notes"
  addedAt: string;                         // ISO timestamp of last use
}
