'use client';

import { useState, useEffect, useRef, useMemo, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { loadDocuments, saveDocument, deleteDocument, loadProfile, loadPdfFilenameSettings, savePdfFilenameSettings } from '@/lib/storage';
import type { GeneratedDocument, OutputType, TemplateStyle, UserProfile, PdfFilenameSettings } from '@/lib/types';
import { buildPrintHtml, BASE_FONT_PT } from '@/lib/buildPrintHtml';
import {
  Loader2, Send, Copy, Download, Check, LayoutTemplate,
  Eye, Code, ChevronDown, ChevronUp, RotateCcw,
  Undo2, X, Plus, Pencil, Settings2,
} from 'lucide-react';

// ── A4 constants ────────────────────────────────────────────────────────────
const A4_W       = 794;
const A4_H       = 1123;
const PAD_TOP_PX = Math.round((8 * 96) / 25.4);
const PAD_BOT_PX = Math.round((8 * 96) / 25.4);
const INNER_H    = A4_H - PAD_TOP_PX - PAD_BOT_PX;
const TARGET     = INNER_H * 0.97;
const COVER_LETTER_FONT_PT = 12;

// ── JD section extractor ────────────────────────────────────────────────────
function extractSection(jd: string, patterns: RegExp[]): string {
  for (const pat of patterns) {
    const idx = jd.search(pat);
    if (idx === -1) continue;
    // Grab up to 8 lines after the header, max 450 chars
    const after = jd.slice(idx);
    const lines = after.split('\n');
    const body: string[] = [];
    for (let i = 1; i < lines.length && body.join('\n').length < 450; i++) {
      const line = lines[i].trim();
      // Stop at next section header
      if (i > 1 && /^#{1,3}\s|^[A-Z][A-Za-z ]{2,30}:?\s*$/.test(lines[i]) && line.length < 60) break;
      if (line) body.push(line);
      if (body.length >= 6) break;
    }
    if (body.length) return body.join('\n');
  }
  return '';
}

function parseJD(jd: string) {
  const responsibilities = extractSection(jd, [
    /what you['']?ll do/i,
    /responsibilities/i,
    /your role/i,
    /about the role/i,
    /you will/i,
    /the role/i,
  ]);
  const requirements = extractSection(jd, [
    /requirements/i,
    /qualifications/i,
    /what you bring/i,
    /what we['']?re looking for/i,
    /must.have/i,
    /you have/i,
    /you need/i,
  ]);
  const payMatch = jd.match(
    /\$\s*[\d,]+\s*[kK]?\s*[-–—]\s*\$?\s*[\d,]+\s*[kK]?|\$\s*[\d,]+\s*[kK]?\s*(per\s+year|\/\s*yr|annually)/i,
  );
  return {
    responsibilities,
    requirements,
    payRange: payMatch ? payMatch[0].trim() : null,
  };
}

// ── Fill-scale ──────────────────────────────────────────────────────────────
async function applyFillScale(iframe: HTMLIFrameElement, isCoverLetter = false) {
  const idoc = iframe.contentDocument;
  const iwin = iframe.contentWindow;
  if (!idoc || !iwin) return;
  const el = idoc.getElementById('resume-root');
  if (!el) return;

  const reflow = () =>
    new Promise<void>((res) =>
      iwin.requestAnimationFrame(() => iwin.requestAnimationFrame(() => res())),
    );
  const measure = () => {
    const s = iwin.getComputedStyle(el);
    return el.scrollHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom);
  };
  const injectPt = (pt: number) => {
    idoc.getElementById('__fill')?.remove();
    const style = idoc.createElement('style');
    style.id = '__fill';
    style.textContent = `html { font-size: ${pt.toFixed(3)}pt !important; }`;
    idoc.head.appendChild(style);
  };
  const inject = (scale: number) => injectPt(BASE_FONT_PT * scale);

  if (isCoverLetter) {
    injectPt(COVER_LETTER_FONT_PT);
    await reflow();
    const h = measure();
    if (h > INNER_H) injectPt(COVER_LETTER_FONT_PT * ((INNER_H * 0.975) / h));
    return;
  }

  const h0 = measure();
  let scale = h0 > 0 ? Math.min(2.6, Math.max(0.4, TARGET / h0)) : 1;
  inject(scale);
  const TOLERANCE = INNER_H * 0.015;
  let lo = 0.35, hi = 2.8;
  for (let i = 0; i < 5; i++) {
    await reflow();
    const h = measure();
    if (h >= TARGET - TOLERANCE && h <= TARGET + TOLERANCE) break;
    if (h > INNER_H)                { hi = scale; scale = (lo + scale) / 2; }
    else if (h < TARGET - TOLERANCE) { lo = scale; scale = (scale + hi) / 2; }
    else break;
    inject(scale);
  }
  await reflow();
  const hFinal = measure();
  if (hFinal > INNER_H) inject(scale * ((INNER_H * 0.975) / hFinal));
}

// ── A4 preview ──────────────────────────────────────────────────────────────
function A4Preview({ content, template, outputType }: {
  content: string; template: TemplateStyle; outputType?: OutputType;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const iframeRef    = useRef<HTMLIFrameElement>(null);
  const [scale, setScale] = useState(1);
  const html = useMemo(() => buildPrintHtml(content, template, outputType), [content, template, outputType]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) =>
      setScale(Math.min(1, (entry.contentRect.width - 48) / A4_W)),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={containerRef} className="w-full h-full overflow-y-auto bg-gray-100 flex flex-col items-center py-8">
      <div style={{ width: A4_W * scale, height: A4_H * scale, flexShrink: 0, position: 'relative' }}>
        <iframe
          ref={iframeRef}
          srcDoc={html}
          title="Document preview"
          onLoad={() => iframeRef.current && applyFillScale(iframeRef.current, outputType === 'cover-letter')}
          style={{
            width: A4_W, height: A4_H, border: 'none', display: 'block',
            transform: `scale(${scale})`, transformOrigin: 'top left',
            boxShadow: '0 8px 32px rgba(0,0,0,0.18)',
          }}
        />
      </div>
      <p className="mt-3 mb-1 text-xs text-gray-400 flex-shrink-0">
        {Math.round(scale * 100)}% &nbsp;·&nbsp; A4 exact preview
      </p>
    </div>
  );
}

const TEMPLATES: { value: TemplateStyle; label: string }[] = [
  { value: 'modern',   label: 'Modern'   },
  { value: 'classic',  label: 'Classic'  },
  { value: 'minimal',  label: 'Minimal'  },
  { value: 'creative', label: 'Creative' },
];

const TAG_COLORS = [
  'bg-blue-100 text-blue-700',
  'bg-violet-100 text-violet-700',
  'bg-emerald-100 text-emerald-700',
];

// ── PDF filename builder ─────────────────────────────────────────────────────
function slugify(s: string) {
  return s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function buildPdfFilename(
  doc: GeneratedDocument,
  profile: UserProfile | null,
  settings: PdfFilenameSettings,
): string {
  const today     = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  const firstName = profile?.name?.split(/\s+/)[0] ?? '';
  const typeSlug  = doc.type === 'cover-letter' ? 'cl' : doc.type;

  const parts: string[] = [];
  if (settings.includeType      && typeSlug)             parts.push(typeSlug);
  if (settings.includeCompany   && doc.company)          parts.push(slugify(doc.company));
  if (settings.includeJobTitle  && doc.jobTitle)         parts.push(slugify(doc.jobTitle));
  if (settings.includeFirstName && firstName)            parts.push(slugify(firstName));
  if (settings.includeDate)                              parts.push(today);

  return parts.join('-') || 'document';
}

// ── PDF filename settings labels ─────────────────────────────────────────────
const PDF_SETTING_FIELDS: Array<{ key: keyof PdfFilenameSettings; label: string; example: (doc: GeneratedDocument, profile: UserProfile | null) => string }> = [
  { key: 'includeType',      label: 'Type',       example: (doc) => doc.type === 'cover-letter' ? 'cl' : doc.type },
  { key: 'includeCompany',   label: 'Company',    example: (doc) => slugify(doc.company || 'company') },
  { key: 'includeJobTitle',  label: 'Job title',  example: (doc) => slugify(doc.jobTitle || 'job-title') },
  { key: 'includeFirstName', label: 'First name', example: (_doc, p) => slugify(p?.name?.split(/\s+/)[0] ?? 'name') },
  { key: 'includeDate',      label: 'Date',       example: () => new Date().toISOString().slice(0, 10) },
];

// ── JD hover tooltip ────────────────────────────────────────────────────────
function JDTooltip({ doc, anchorY, onStayOpen, onLeave }: {
  doc: GeneratedDocument;
  anchorY: number;
  onStayOpen: () => void;
  onLeave: () => void;
}) {
  const { responsibilities, requirements, payRange } = useMemo(
    () => parseJD(doc.jobDescription ?? ''),
    [doc.jobDescription],
  );

  const [logoError, setLogoError] = useState(false);

  // Clamp vertically so it never goes off-screen
  const top = Math.min(anchorY, (typeof window !== 'undefined' ? window.innerHeight : 800) - 440);

  return (
    <div
      className="fixed z-50 w-80 bg-white border border-gray-200 rounded-2xl shadow-2xl overflow-hidden"
      style={{ left: 252, top: Math.max(8, top) }}
      onMouseEnter={onStayOpen}
      onMouseLeave={onLeave}
    >
      {/* Company header */}
      <div className="flex items-center gap-3 px-4 py-3 bg-gray-50 border-b border-gray-100">
        {doc.jobCompanyDomain && !logoError ? (
          <img
            src={`https://logo.clearbit.com/${doc.jobCompanyDomain}`}
            alt=""
            className="w-9 h-9 rounded-lg object-contain bg-white border border-gray-200 p-0.5 flex-shrink-0"
            onError={() => setLogoError(true)}
          />
        ) : (
          <div className="w-9 h-9 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center text-sm font-bold flex-shrink-0">
            {(doc.company || doc.jobTitle || '?')[0].toUpperCase()}
          </div>
        )}
        <div className="min-w-0">
          <div className="text-sm font-semibold text-gray-900 truncate">{doc.company || '—'}</div>
          <div className="text-xs text-gray-500 truncate">{doc.jobTitle}</div>
          {doc.jobLocation && (
            <div className="text-xs text-gray-400 truncate">{doc.jobLocation}</div>
          )}
          {payRange && (
            <div className="text-xs font-medium text-emerald-600 mt-0.5">{payRange}</div>
          )}
        </div>
      </div>

      {/* JD sections */}
      <div className="px-4 py-3 space-y-3 max-h-80 overflow-y-auto text-xs text-gray-700 leading-relaxed">
        {responsibilities ? (
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 mb-1">
              What you&apos;ll do
            </div>
            <p className="whitespace-pre-line">{responsibilities}</p>
          </div>
        ) : null}
        {requirements ? (
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 mb-1">
              Requirements
            </div>
            <p className="whitespace-pre-line">{requirements}</p>
          </div>
        ) : null}
        {!responsibilities && !requirements && (
          <p className="text-gray-400 italic text-center py-4">No JD preview available</p>
        )}
      </div>
    </div>
  );
}

// ── Main editor ─────────────────────────────────────────────────────────────
function EditorContent() {
  const router       = useRouter();
  const searchParams = useSearchParams();
  const docId        = searchParams.get('id');

  const [docs, setDocs]               = useState<GeneratedDocument[]>([]);
  const [doc, setDoc]                 = useState<GeneratedDocument | null>(null);
  const [editContent, setEditContent] = useState('');
  const [template, setTemplate]       = useState<TemplateStyle>('modern');
  const [viewMode, setViewMode]       = useState<'preview' | 'source'>('preview');
  const [originalContent, setOriginalContent] = useState('');
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  // Undo
  const [undoStack, setUndoStack] = useState<string[]>([]);

  // Auto-save
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'pending' | 'saved'>('idle');
  const lastSavedContentRef = useRef('');
  const autoSaveTimerRef    = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Delete confirmation
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const deleteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Metadata panel (toggle per selected doc)
  const [metaPanelOpen, setMetaPanelOpen] = useState(false);
  const [metaTitle, setMetaTitle]         = useState('');
  const [metaTags, setMetaTags]           = useState<string[]>([]);
  const [metaDesc, setMetaDesc]           = useState('');
  const [tagInput, setTagInput]           = useState('');

  // Hover tooltip
  const [hoveredDoc, setHoveredDoc]   = useState<GeneratedDocument | null>(null);
  const [tooltipY, setTooltipY]       = useState(0);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // PDF filename settings
  const [pdfSettings, setPdfSettings]           = useState<PdfFilenameSettings>(loadPdfFilenameSettings);
  const [showPdfSettings, setShowPdfSettings]   = useState(false);
  const pdfSettingsRef = useRef<HTMLDivElement>(null);

  // UI
  const [aiInstruction, setAiInstruction] = useState('');
  const [loading, setLoading]             = useState(false);
  const [copied, setCopied]               = useState(false);
  const [downloading, setDownloading]     = useState(false);
  const [aiPanelOpen, setAiPanelOpen]     = useState(true);

  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // ── Close PDF settings on outside click ──────────────────────────────────
  useEffect(() => {
    if (!showPdfSettings) return;
    const handler = (e: MouseEvent) => {
      if (pdfSettingsRef.current && !pdfSettingsRef.current.contains(e.target as Node)) {
        setShowPdfSettings(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showPdfSettings]);

  // ── Helpers ──────────────────────────────────────────────────────────────
  const persistDoc = (updated: GeneratedDocument) => {
    saveDocument(updated);
    setDoc(updated);
    setDocs(prev => prev.map(d => d.id === updated.id ? updated : d));
  };

  // ── Load ─────────────────────────────────────────────────────────────────
  useEffect(() => {
    const allDocs = loadDocuments();
    setDocs(allDocs);
    const target = docId ? allDocs.find(d => d.id === docId) : allDocs[0];
    if (target) loadDoc(target);
    setUserProfile(loadProfile());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId]);

  const loadDoc = (d: GeneratedDocument) => {
    setDoc(d);
    setEditContent(d.content);
    setOriginalContent(d.content);
    setTemplate(d.template);
    lastSavedContentRef.current = d.content;
    setUndoStack([]);
    setAutoSaveStatus('idle');
    setMetaPanelOpen(false);
    setMetaTitle(d.customTitle ?? d.jobTitle);
    setMetaTags(d.tags ?? []);
    setMetaDesc(d.description ?? '');
    setTagInput('');
  };

  // ── Auto-save ─────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!doc) return;
    const unchanged = editContent === lastSavedContentRef.current && template === doc.template;
    if (unchanged) return;
    setAutoSaveStatus('pending');
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(() => {
      persistDoc({ ...doc, content: editContent, template });
      lastSavedContentRef.current = editContent;
      setAutoSaveStatus('saved');
      setTimeout(() => setAutoSaveStatus('idle'), 2000);
    }, 1500);
    return () => { if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editContent, template]);

  // ── Select doc ────────────────────────────────────────────────────────────
  const handleSelectDoc = (d: GeneratedDocument) => {
    loadDoc(d);
    router.replace(`/editor?id=${d.id}`);
  };

  // ── Undo ─────────────────────────────────────────────────────────────────
  const pushUndo = () => setUndoStack(prev => [...prev.slice(-19), editContent]);
  const handleUndo = () => {
    setUndoStack(prev => {
      if (!prev.length) return prev;
      setEditContent(prev[prev.length - 1]);
      return prev.slice(0, -1);
    });
  };

  // ── Delete ────────────────────────────────────────────────────────────────
  const handleDeleteClick = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setDeleteConfirmId(id);
    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    deleteTimerRef.current = setTimeout(() => setDeleteConfirmId(null), 4000);
  };
  const handleDeleteConfirm = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    deleteDocument(id);
    const remaining = docs.filter(d => d.id !== id);
    setDocs(remaining);
    setDeleteConfirmId(null);
    if (doc?.id === id) {
      if (remaining.length > 0) { loadDoc(remaining[0]); router.replace(`/editor?id=${remaining[0].id}`); }
      else                       { setDoc(null); setEditContent(''); router.replace('/editor'); }
    }
  };
  const handleDeleteCancel = (e: React.MouseEvent) => { e.stopPropagation(); setDeleteConfirmId(null); };

  // ── Metadata ──────────────────────────────────────────────────────────────
  const saveMetaTitle = () => {
    if (!doc) return;
    const t = metaTitle.trim();
    persistDoc({ ...doc, customTitle: t && t !== doc.jobTitle ? t : undefined });
  };
  const addTag = () => {
    if (!doc) return;
    const tag = tagInput.trim();
    if (!tag || metaTags.length >= 3 || metaTags.includes(tag)) return;
    const tags = [...metaTags, tag];
    setMetaTags(tags); setTagInput('');
    persistDoc({ ...doc, tags });
  };
  const removeTag = (tag: string) => {
    if (!doc) return;
    const tags = metaTags.filter(t => t !== tag);
    setMetaTags(tags);
    persistDoc({ ...doc, tags });
  };
  const saveDescription = () => {
    if (!doc) return;
    persistDoc({ ...doc, description: metaDesc.trim() || undefined });
  };

  // ── Hover tooltip ─────────────────────────────────────────────────────────
  const handleDocHoverEnter = (d: GeneratedDocument, e: React.MouseEvent) => {
    if (!d.jobDescription) return;
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    hoverTimerRef.current = setTimeout(() => {
      setTooltipY(rect.top);
      setHoveredDoc(d);
    }, 350);
  };
  // Use a short grace period so the cursor can travel from the sidebar item
  // into the tooltip without it flickering away.
  const handleDocHoverLeave = () => {
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = setTimeout(() => setHoveredDoc(null), 180);
  };
  // Called when the cursor enters the tooltip — cancels the pending hide.
  const handleTooltipStayOpen = () => {
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
  };

  // ── AI edit ───────────────────────────────────────────────────────────────
  const handleAiEdit = async () => {
    if (!aiInstruction.trim() || !doc) return;
    pushUndo();
    setLoading(true);
    try {
      const res = await fetch('/api/ai-edit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: editContent, instruction: aiInstruction,
          outputType: doc.type, profile: userProfile,
        }),
      });
      if (!res.ok) throw new Error('AI edit failed');
      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let newContent = '';
      setEditContent('');
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        newContent += decoder.decode(value, { stream: true });
        setEditContent(newContent);
      }
      setAiInstruction('');
    } catch (e) { console.error(e); }
    finally     { setLoading(false); }
  };

  // ── Other ─────────────────────────────────────────────────────────────────
  const handleCopy = async () => {
    await navigator.clipboard.writeText(editContent);
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  };
  const handleDownload = async () => {
    if (!doc) return;
    setDownloading(true);
    try {
      const { downloadAsPDF } = await import('@/lib/pdfExport');
      const filename = buildPdfFilename(doc, userProfile, pdfSettings);
      await downloadAsPDF(editContent, template, filename, doc.type);
    } catch (e) { console.error(e); }
    finally     { setDownloading(false); }
  };

  const togglePdfSetting = (key: keyof PdfFilenameSettings) => {
    const updated = { ...pdfSettings, [key]: !pdfSettings[key] };
    setPdfSettings(updated);
    savePdfFilenameSettings(updated);
  };

  // ── Empty state ───────────────────────────────────────────────────────────
  if (docs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-96 text-gray-500">
        <p className="font-medium">No documents yet</p>
        <p className="text-sm mt-1">Generate a resume or cover letter first</p>
        <button onClick={() => router.push('/generate')}
          className="mt-4 bg-blue-600 text-white rounded-lg px-4 py-2 text-sm hover:bg-blue-700">
          Go to Generate
        </button>
      </div>
    );
  }

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="flex h-[calc(100vh-3.5rem)]">

      {/* ── Sidebar ── */}
      <aside className="w-60 border-r border-gray-200 bg-white flex flex-col shrink-0 overflow-hidden">
        <div className="px-3 py-3 border-b border-gray-200">
          <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Documents</h2>
        </div>

        <div className="flex-1 overflow-y-auto py-1">
          {docs.map((d) => {
            const isSelected   = doc?.id === d.id;
            const isConfirming = deleteConfirmId === d.id;
            const displayTitle = d.customTitle ?? d.jobTitle;

            return (
              <div key={d.id}>
                {/* List item */}
                <div
                  onClick={() => !isConfirming && handleSelectDoc(d)}
                  onMouseEnter={(e) => handleDocHoverEnter(d, e)}
                  onMouseLeave={handleDocHoverLeave}
                  className={`group relative px-3 py-2.5 cursor-pointer transition-colors border-l-2 ${
                    isSelected ? 'border-blue-500 bg-blue-50' : 'border-transparent hover:bg-gray-50'
                  }`}
                >
                  {isConfirming ? (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-red-600 font-medium flex-1 truncate">Delete?</span>
                      <button onClick={(e) => handleDeleteConfirm(e, d.id)}
                        className="text-xs px-2 py-0.5 bg-red-600 text-white rounded hover:bg-red-700">Yes</button>
                      <button onClick={handleDeleteCancel}
                        className="text-xs px-2 py-0.5 bg-gray-200 text-gray-700 rounded hover:bg-gray-300">No</button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-1">
                        <span className="text-xs font-medium text-gray-900 truncate leading-snug">{displayTitle}</span>
                        <div className="flex items-center gap-0.5 shrink-0">
                          {/* Edit metadata button (selected only) */}
                          {isSelected && (
                            <button
                              onClick={(e) => { e.stopPropagation(); setMetaPanelOpen(o => !o); }}
                              title="Edit metadata"
                              className="p-0.5 rounded text-gray-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            onClick={(e) => handleDeleteClick(e, d.id)}
                            title="Delete"
                            className={`p-0.5 rounded text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors ${
                              isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                            }`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      <div className="text-xs text-gray-400 mt-0.5">
                        {d.type.replace('-', ' ')} · {new Date(d.createdAt).toLocaleDateString()}
                      </div>

                      {(d.tags ?? []).length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {(d.tags ?? []).map((tag, i) => (
                            <span key={tag}
                              className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${TAG_COLORS[i % TAG_COLORS.length]}`}>
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* Metadata panel (selected + panel open) */}
                {isSelected && metaPanelOpen && !isConfirming && (
                  <div className="mx-2 mb-2 p-2.5 bg-gray-50 border border-gray-200 rounded-lg space-y-2.5">
                    {/* Title */}
                    <div>
                      <label className="block text-[10px] font-semibold text-gray-500 uppercase tracking-wide mb-1">Title</label>
                      <input
                        value={metaTitle}
                        onChange={e => setMetaTitle(e.target.value)}
                        onBlur={saveMetaTitle}
                        onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()}
                        className="w-full text-xs px-2 py-1.5 border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500 bg-white"
                        placeholder="Custom title…"
                      />
                    </div>

                    {/* Tags */}
                    <div>
                      <label className="block text-[10px] font-semibold text-gray-500 uppercase tracking-wide mb-1">
                        Tags <span className="font-normal normal-case text-gray-400">({metaTags.length}/3)</span>
                      </label>
                      <div className="flex flex-wrap gap-1 mb-1.5">
                        {metaTags.map((tag, i) => (
                          <span key={tag}
                            className={`inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded-full font-medium ${TAG_COLORS[i % TAG_COLORS.length]}`}>
                            {tag}
                            <button onClick={() => removeTag(tag)} className="opacity-60 hover:opacity-100 ml-0.5">
                              <X className="w-2.5 h-2.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                      {metaTags.length < 3 && (
                        <div className="flex gap-1">
                          <input
                            value={tagInput}
                            onChange={e => setTagInput(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && addTag()}
                            className="flex-1 text-xs px-2 py-1 border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500 bg-white"
                            placeholder="Add tag…" maxLength={20}
                          />
                          <button onClick={addTag} disabled={!tagInput.trim()}
                            className="p-1 text-blue-600 hover:bg-blue-50 rounded disabled:opacity-30 transition-colors">
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Notes */}
                    <div>
                      <label className="block text-[10px] font-semibold text-gray-500 uppercase tracking-wide mb-1">Notes</label>
                      <textarea
                        value={metaDesc}
                        onChange={e => setMetaDesc(e.target.value)}
                        onBlur={saveDescription}
                        rows={2}
                        className="w-full text-xs px-2 py-1.5 border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500 bg-white resize-none"
                        placeholder="Add notes…"
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </aside>

      {/* ── Hover tooltip ── */}
      {hoveredDoc && hoveredDoc.jobDescription && (
        <JDTooltip
          doc={hoveredDoc}
          anchorY={tooltipY}
          onStayOpen={handleTooltipStayOpen}
          onLeave={handleDocHoverLeave}
        />
      )}

      {/* ── Main editor ── */}
      <div className="flex-1 flex flex-col min-w-0">

        {/* Toolbar */}
        <div className="flex items-center justify-between px-4 py-2 border-b border-gray-200 bg-white gap-3">
          <div className="flex items-center gap-2 min-w-0">
            {doc && (
              <span className="text-sm font-medium text-gray-700 truncate">
                {doc.customTitle ?? doc.jobTitle}{doc.company ? ` — ${doc.company}` : ''}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Auto-save indicator */}
            <span className={`text-xs transition-opacity duration-300 ${
              autoSaveStatus === 'pending' ? 'text-gray-400 opacity-100'
              : autoSaveStatus === 'saved' ? 'text-green-600 opacity-100'
              : 'opacity-0'
            }`}>
              {autoSaveStatus === 'pending' ? 'Saving…' : '✓ Saved'}
            </span>

            {/* Template switcher */}
            <div className="flex items-center gap-1.5">
              <LayoutTemplate className="w-3.5 h-3.5 text-gray-500" />
              <select
                value={template}
                onChange={e => setTemplate(e.target.value as TemplateStyle)}
                className="text-xs border border-gray-300 rounded px-1.5 py-1 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                {TEMPLATES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>

            {/* View toggle */}
            <div className="flex rounded-md border border-gray-300 overflow-hidden">
              <button onClick={() => setViewMode('preview')}
                className={`flex items-center gap-1 px-2 py-1 text-xs transition-colors ${
                  viewMode === 'preview' ? 'bg-gray-100 text-gray-900' : 'text-gray-600 hover:bg-gray-50'
                }`}>
                <Eye className="w-3.5 h-3.5" /> Preview
              </button>
              <button onClick={() => setViewMode('source')}
                className={`flex items-center gap-1 px-2 py-1 text-xs border-l border-gray-300 transition-colors ${
                  viewMode === 'source' ? 'bg-gray-100 text-gray-900' : 'text-gray-600 hover:bg-gray-50'
                }`}>
                <Code className="w-3.5 h-3.5" /> Source
              </button>
            </div>

            {/* Undo */}
            <button onClick={handleUndo} disabled={undoStack.length === 0}
              title="Undo last AI edit"
              className="p-1.5 text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded transition-colors disabled:opacity-30">
              <Undo2 className="w-3.5 h-3.5" />
            </button>

            {/* Reset to original */}
            <button onClick={() => setEditContent(originalContent)} title="Reset to original"
              className="p-1.5 text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded transition-colors">
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            {/* Copy */}
            <button onClick={handleCopy} title="Copy markdown"
              className="p-1.5 text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded transition-colors">
              {copied ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
            </button>

            {/* Download PDF + settings */}
            <div ref={pdfSettingsRef} className="relative flex items-center">
              <button onClick={handleDownload} disabled={downloading} title="Download PDF"
                className="inline-flex items-center gap-1 px-2 py-1.5 text-xs text-gray-600 hover:text-gray-800 hover:bg-gray-100 rounded-l transition-colors disabled:opacity-50 border-r border-gray-200">
                {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                PDF
              </button>
              <button
                onClick={() => setShowPdfSettings(s => !s)}
                title="Filename settings"
                className={`p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-r transition-colors ${showPdfSettings ? 'bg-gray-100 text-gray-700' : ''}`}
              >
                <Settings2 className="w-3 h-3" />
              </button>

              {/* Settings popover */}
              {showPdfSettings && doc && (
                <div className="absolute right-0 top-full mt-1.5 z-50 w-72 bg-white border border-gray-200 rounded-xl shadow-xl p-4">
                  <p className="text-xs font-semibold text-gray-700 mb-3">PDF Filename</p>

                  <div className="space-y-2 mb-3">
                    {PDF_SETTING_FIELDS.map(({ key, label, example }) => {
                      const eg = example(doc, userProfile);
                      return (
                        <label key={key} className="flex items-center justify-between gap-3 cursor-pointer group">
                          <div className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={pdfSettings[key]}
                              onChange={() => togglePdfSetting(key)}
                              className="w-3.5 h-3.5 rounded accent-blue-600 shrink-0"
                            />
                            <span className="text-xs text-gray-700">{label}</span>
                          </div>
                          <span className="text-[10px] text-gray-400 font-mono truncate max-w-[130px] shrink-0">{eg}</span>
                        </label>
                      );
                    })}
                  </div>

                  <div className="border-t border-gray-100 pt-2.5">
                    <p className="text-[10px] text-gray-400 mb-1">Preview</p>
                    <p className="text-[11px] font-mono text-gray-700 break-all leading-relaxed bg-gray-50 rounded-lg px-2.5 py-1.5">
                      {buildPdfFilename(doc, userProfile, pdfSettings)}.pdf
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Editor / Preview */}
        <div className="flex-1 overflow-hidden flex flex-col">
          <div className="flex-1 overflow-hidden">
            {viewMode === 'preview'
              ? doc && <A4Preview content={editContent} template={template} outputType={doc.type} />
              : (
                <div className="w-full h-full overflow-y-auto p-6 bg-gray-50">
                  <div className="max-w-2xl mx-auto h-full">
                    <textarea
                      ref={textareaRef}
                      value={editContent}
                      onChange={e => setEditContent(e.target.value)}
                      onBlur={pushUndo}
                      className="w-full h-full min-h-96 bg-white border border-gray-200 rounded-xl p-4 text-sm font-mono text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                      spellCheck={false}
                    />
                  </div>
                </div>
              )}
          </div>

          {/* AI Edit panel */}
          <div className="border-t border-gray-200 bg-white">
            <button
              onClick={() => setAiPanelOpen(!aiPanelOpen)}
              className="w-full flex items-center justify-between px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
            >
              <span>AI Edit Assistant</span>
              {aiPanelOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            </button>

            {aiPanelOpen && (
              <div className="px-4 pb-4">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={aiInstruction}
                    onChange={e => setAiInstruction(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && !e.shiftKey && handleAiEdit()}
                    placeholder="e.g. Make the tone more confident, shorten the summary…"
                    className="flex-1 px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    disabled={loading}
                  />
                  <button
                    onClick={handleAiEdit}
                    disabled={loading || !aiInstruction.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    {loading ? 'Editing…' : 'Edit'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-2 mt-2">
                  {['Make it more concise', 'Use stronger action verbs', 'Add more quantified achievements',
                    'Make tone more confident', 'Fix grammar and flow', 'Add industry keywords'].map(s => (
                    <button key={s} onClick={() => setAiInstruction(s)}
                      className="text-xs px-2.5 py-1 bg-gray-100 text-gray-600 rounded-full hover:bg-gray-200 transition-colors">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function EditorPage() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center h-96"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>}>
      <EditorContent />
    </Suspense>
  );
}
