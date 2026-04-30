'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { loadProfile, saveDocument } from '@/lib/storage';
import { generateId } from '@/lib/utils';
import type { UserProfile, OutputType, TemplateStyle, GeneratedDocument } from '@/lib/types';
import MarkdownRenderer from '@/components/MarkdownRenderer';
import {
  Loader2, Wand2, Copy, Edit3, ArrowRight,
  FileText, Mail, BookOpen, Link as LinkIcon,
  Check, Download, LayoutTemplate, X, Users,
} from 'lucide-react';

interface ImportedJob {
  jobTitle:       string;
  company:        string;
  location:       string;
  jobDescription: string;
  contacts:       string;
  sourceUrl:      string;
  sourceName:     string;
  importedAt:     string;
}

const OUTPUT_TYPES: { value: OutputType; label: string; icon: React.ReactNode; desc: string }[] = [
  { value: 'resume', label: 'Resume', icon: <FileText className="w-4 h-4" />, desc: 'Tailored 1-page resume' },
  { value: 'cover-letter', label: 'Cover Letter', icon: <BookOpen className="w-4 h-4" />, desc: 'Compelling cover letter' },
  { value: 'email', label: 'Intro Email', icon: <Mail className="w-4 h-4" />, desc: 'Email to hiring manager' },
];

const TEMPLATES: { value: TemplateStyle; label: string; color: string }[] = [
  { value: 'modern', label: 'Modern', color: 'border-blue-500 text-blue-700 bg-blue-50' },
  { value: 'classic', label: 'Classic', color: 'border-gray-500 text-gray-700 bg-gray-50' },
  { value: 'minimal', label: 'Minimal', color: 'border-green-500 text-green-700 bg-green-50' },
  { value: 'creative', label: 'Creative', color: 'border-purple-500 text-purple-700 bg-purple-50' },
];

export default function GeneratePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [jobDescription, setJobDescription] = useState('');
  const [jobUrl, setJobUrl] = useState('');
  const [outputType, setOutputType] = useState<OutputType>('resume');
  const [template, setTemplate] = useState<TemplateStyle>('modern');
  const [additionalInstructions, setAdditionalInstructions] = useState('');
  const [generatedContent, setGeneratedContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const outputRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setProfile(loadProfile());

    // Read job data imported from the Chrome extension
    const readJob = () => {
      const raw = localStorage.getItem('resume_app_job');
      if (!raw) return;
      try {
        const job: ImportedJob = JSON.parse(raw);
        setImportedJob(job);
        if (job.jobDescription) setJobDescription(job.jobDescription);
      } catch { /* ignore */ }
    };
    readJob();

    const onStorage = (e: StorageEvent) => {
      if (e.key === 'resume_app_job') readJob();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const fetchJobUrl = async () => {
    if (!jobUrl) return;
    setFetchingUrl(true);
    setError('');
    try {
      const res = await fetch('/api/fetch-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: jobUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setJobDescription(data.text);
    } catch (e) {
      setError(`Could not fetch URL: ${String(e)}. Please paste the job description manually.`);
    } finally {
      setFetchingUrl(false);
    }
  };

  const handleGenerate = async () => {
    if (!profile) {
      setError('Please build your profile first.');
      return;
    }
    if (!jobDescription.trim()) {
      setError('Please provide a job description.');
      return;
    }

    setLoading(true);
    setError('');
    setGeneratedContent('');

    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile, jobDescription, outputType, template, additionalInstructions }),
      });

      if (!res.ok) throw new Error('Generation failed');

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let content = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        content += decoder.decode(value, { stream: true });
        setGeneratedContent(content);
        outputRef.current?.scrollTo({ top: outputRef.current.scrollHeight, behavior: 'smooth' });
      }

      // Save to history
      const _jobTitle = importedJob?.jobTitle || extractJobTitle(jobDescription);
      const _company  = importedJob?.company  || extractCompany(jobDescription);
      const doc: GeneratedDocument = {
        id: generateId(),
        type: outputType,
        content,
        jobTitle: _jobTitle,
        company:  _company,
        template,
        createdAt: new Date().toISOString(),
        customTitle: _company && _jobTitle ? `${_company} — ${_jobTitle}` : undefined,
        tags: suggestTagsFromJD(jobDescription),
        jobDescription: jobDescription.slice(0, 6000),
        jobLocation: importedJob?.location || undefined,
        jobCompanyDomain: (() => { try { return importedJob?.sourceUrl ? new URL(importedJob.sourceUrl).hostname : undefined; } catch { return undefined; } })(),
      };
      saveDocument(doc);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(generatedContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleEditInEditor = () => {
    if (!generatedContent) return;
    const _jobTitle = importedJob?.jobTitle || extractJobTitle(jobDescription);
    const _company  = importedJob?.company  || extractCompany(jobDescription);
    const doc: GeneratedDocument = {
      id: 'current',
      type: outputType,
      content: generatedContent,
      jobTitle: _jobTitle,
      company:  _company,
      template,
      createdAt: new Date().toISOString(),
      customTitle: _company && _jobTitle ? `${_company} — ${_jobTitle}` : undefined,
      tags: suggestTagsFromJD(jobDescription),
      jobDescription: jobDescription.slice(0, 6000),
      jobLocation: importedJob?.location || undefined,
      jobCompanyDomain: (() => { try { return importedJob?.sourceUrl ? new URL(importedJob.sourceUrl).hostname : undefined; } catch { return undefined; } })(),
    };
    saveDocument(doc);
    router.push('/editor?id=current');
  };

  const [importedJob, setImportedJob] = useState<ImportedJob | null>(null);
  const [downloading, setDownloading] = useState(false);

  const handleDownload = async () => {
    if (!generatedContent) return;
    setDownloading(true);
    try {
      const { downloadAsPDF } = await import('@/lib/pdfExport');
      const name = `${outputType}-${extractJobTitle(jobDescription).replace(/\s+/g, '-').toLowerCase()}`;
      await downloadAsPDF(generatedContent, template, name, outputType);
    } catch (e) {
      console.error('PDF export failed:', e);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Generate Documents</h1>
        <p className="text-gray-600 mt-1 text-sm">
          Provide a job description and get a tailored resume, cover letter, or intro email.
        </p>
      </div>

      {!profile && (
        <div className="mb-6 bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center justify-between">
          <p className="text-sm text-amber-800">You haven&apos;t built a profile yet. Build one for best results.</p>
          <button onClick={() => router.push('/profile')} className="text-sm font-medium text-amber-900 underline">
            Build Profile →
          </button>
        </div>
      )}

      {/* Imported job banner */}
      {importedJob && (
        <div className="mb-6 bg-green-50 border border-green-200 rounded-xl p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-green-800">
                ✓ Job imported from {importedJob.sourceName}
              </p>
              <p className="text-sm text-green-700 mt-0.5">
                {[importedJob.jobTitle, importedJob.company, importedJob.location].filter(Boolean).join(' · ')}
              </p>
              {importedJob.contacts && (
                <details className="mt-2">
                  <summary className="text-xs text-green-700 cursor-pointer flex items-center gap-1 select-none">
                    <Users className="w-3 h-3" /> People you can reach out to
                  </summary>
                  <p className="text-xs text-green-700 mt-1 whitespace-pre-wrap leading-relaxed max-h-32 overflow-y-auto bg-white/60 rounded p-2">
                    {importedJob.contacts}
                  </p>
                </details>
              )}
            </div>
            <button
              onClick={() => {
                localStorage.removeItem('resume_app_job');
                setImportedJob(null);
              }}
              className="text-green-500 hover:text-green-700 shrink-0 mt-0.5"
              title="Dismiss"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-8">
        {/* Left: Configuration */}
        <div className="space-y-6">
          {/* Output type */}
          <div className="bg-white rounded-xl border border-gray-200 p-5">
            <h2 className="font-semibold text-gray-900 mb-3 text-sm">Document Type</h2>
            <div className="grid grid-cols-3 gap-2">
              {OUTPUT_TYPES.map((t) => (
                <button
                  key={t.value}
                  onClick={() => setOutputType(t.value)}
                  className={`flex flex-col items-center gap-1.5 p-3 rounded-lg border text-center transition-colors ${
                    outputType === t.value
                      ? 'border-blue-500 bg-blue-50 text-blue-700'
                      : 'border-gray-200 text-gray-600 hover:border-gray-300'
                  }`}
                >
                  {t.icon}
                  <span className="text-xs font-medium">{t.label}</span>
                  <span className="text-xs text-gray-500 leading-tight">{t.desc}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Template (only for resume) */}
          {outputType === 'resume' && (
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <h2 className="font-semibold text-gray-900 mb-3 text-sm flex items-center gap-2">
                <LayoutTemplate className="w-4 h-4" />
                Style Template
              </h2>
              <div className="grid grid-cols-2 gap-2">
                {TEMPLATES.map((t) => (
                  <button
                    key={t.value}
                    onClick={() => setTemplate(t.value)}
                    className={`px-3 py-2 rounded-lg border text-sm font-medium transition-colors ${
                      template === t.value ? t.color + ' border-2' : 'border-gray-200 text-gray-600 hover:border-gray-300'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Job Description */}
          <div className="bg-white rounded-xl border border-gray-200 p-5">
            <h2 className="font-semibold text-gray-900 mb-3 text-sm">Job Description</h2>
            {/* URL fetch */}
            <div className="flex gap-2 mb-3">
              <div className="relative flex-1">
                <LinkIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                <input
                  type="url"
                  value={jobUrl}
                  onChange={(e) => setJobUrl(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && fetchJobUrl()}
                  placeholder="Job URL (optional)"
                  className="w-full pl-8 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <button
                onClick={fetchJobUrl}
                disabled={fetchingUrl || !jobUrl}
                className="px-3 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm hover:bg-gray-200 disabled:opacity-50 transition-colors"
              >
                {fetchingUrl ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Fetch'}
              </button>
            </div>
            <textarea
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              rows={8}
              placeholder="Paste the full job description here..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
          </div>

          {/* Additional instructions */}
          <div className="bg-white rounded-xl border border-gray-200 p-5">
            <h2 className="font-semibold text-gray-900 mb-2 text-sm">Additional Instructions</h2>
            <textarea
              value={additionalInstructions}
              onChange={(e) => setAdditionalInstructions(e.target.value)}
              rows={3}
              placeholder="Optional: e.g. 'Emphasize my leadership experience', 'Keep it under 400 words', 'Use a more formal tone'"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <button
            onClick={handleGenerate}
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 bg-blue-600 text-white rounded-lg px-4 py-3 font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <Wand2 className="w-4 h-4" />
                Generate {OUTPUT_TYPES.find((t) => t.value === outputType)?.label}
              </>
            )}
          </button>
        </div>

        {/* Right: Output */}
        <div className="bg-white rounded-xl border border-gray-200 flex flex-col min-h-96">
          {/* Toolbar */}
          {generatedContent && (
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-200 bg-gray-50 rounded-t-xl">
              <span className="text-xs text-gray-500 font-medium">
                Generated {OUTPUT_TYPES.find((t) => t.value === outputType)?.label}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-gray-600 hover:text-gray-900 hover:bg-gray-200 rounded transition-colors"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button
                  onClick={handleDownload}
                  disabled={downloading}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-gray-600 hover:text-gray-900 hover:bg-gray-200 rounded transition-colors disabled:opacity-50"
                >
                  {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  {downloading ? 'Exporting…' : 'PDF'}
                </button>
                <button
                  onClick={handleEditInEditor}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit
                </button>
              </div>
            </div>
          )}

          <div
            ref={outputRef}
            className="flex-1 p-6 overflow-y-auto"
          >
            {generatedContent ? (
              <MarkdownRenderer content={generatedContent} template={template} />
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-gray-400">
                <Wand2 className="w-10 h-10 mb-3 opacity-30" />
                <p className="text-sm font-medium">Your document will appear here</p>
                <p className="text-xs mt-1">Fill in the job description and click generate</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function extractJobTitle(jd: string): string {
  const firstLine = jd.split('\n').find((l) => l.trim().length > 5) || '';
  return firstLine.trim().slice(0, 60) || 'Position';
}

function extractCompany(jd: string): string {
  const match = jd.match(/(?:at|@)\s+([A-Z][a-zA-Z\s]+?)(?:\s|,|\.|\n)/);
  return match?.[1]?.trim() || 'Company';
}

// ── Rule-based tag suggestion from JD requirements ─────────────────────────────
const TAG_RULES: Array<{ tag: string; pattern: RegExp }> = [
  { tag: 'A/B Testing',        pattern: /a\/b\s*test|split\s*test|multivariate\s*test|experimentation\s*platform/i },
  { tag: 'Machine Learning',   pattern: /machine\s*learning|\bml\b|deep\s*learning|neural\s*net|\bllm\b|ai\/ml/i },
  { tag: 'Python',             pattern: /\bpython\b/i },
  { tag: 'SQL',                pattern: /\bsql\b|\bpostgres|\bmysql|\bbigquery|\bsnowflake|\bdbt\b/i },
  { tag: 'Data Analysis',      pattern: /data\s*analy|statistical\s*analy|quantitative\s*analy/i },
  { tag: 'Product Analytics',  pattern: /product\s*analytics|mixpanel|amplitude|looker|tableau/i },
  { tag: 'JavaScript',         pattern: /\bjavascript\b|\bnode\.?js\b/i },
  { tag: 'TypeScript',         pattern: /\btypescript\b/i },
  { tag: 'React',              pattern: /\breact\.?js?\b/i },
  { tag: 'Java',               pattern: /\bjava\b(?!script)/i },
  { tag: 'Golang',             pattern: /\bgolang\b|\bgo\s+language/i },
  { tag: 'AWS',                pattern: /\baws\b|amazon\s*web\s*services/i },
  { tag: 'GCP',                pattern: /\bgcp\b|google\s*cloud\s*platform/i },
  { tag: 'Azure',              pattern: /\bazure\b/i },
  { tag: 'Docker',             pattern: /\bdocker\b|\bcontaineriz/i },
  { tag: 'Kubernetes',         pattern: /\bkubernetes\b|\bk8s\b/i },
  { tag: 'System Design',      pattern: /system\s*design|distributed\s*system|large.scale/i },
  { tag: 'People Management',  pattern: /people\s*manag|manage\s*(a\s*)?team|direct\s*report/i },
  { tag: 'Cross-functional',   pattern: /cross.functional|stakeholder\s*manag|collaborate.*team/i },
  { tag: 'Mobile',             pattern: /\bios\b|\bandroid\b|\breact\s*native|\bflutter\b/i },
  { tag: 'Agile',              pattern: /\bagile\b|\bscrum\b|\bsprint\b/i },
  { tag: 'Product Strategy',   pattern: /product\s*roadmap|product\s*strateg|\bprd\b|product\s*vision/i },
];

/** Extract up to 2 skill tags from a job description. Scans the requirements
 *  section first, then the full JD, returning the two highest-priority matches. */
function suggestTagsFromJD(jd: string): string[] {
  // Try to isolate the requirements / qualifications section for better signal
  const reqMatch = jd.match(
    /(?:requirements?|qualifications?|what\s+(?:you['']?(?:ll|re)|we['']?re\s+looking)|must.have)[\s\S]{0,1200}/i,
  );
  const haystack = reqMatch ? reqMatch[0] : jd;

  const tags: string[] = [];
  for (const rule of TAG_RULES) {
    if (rule.pattern.test(haystack)) {
      tags.push(rule.tag);
      if (tags.length === 2) break;
    }
  }
  return tags;
}
