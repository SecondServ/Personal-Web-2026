'use client';

import { useState } from 'react';
import type { UserProfile, WorkExperience, Education, SkillGroup, Project, Certification } from '@/lib/types';
import { Plus, Trash2, Check, X } from 'lucide-react';

interface Props {
  profile: UserProfile;
  onSave: (updated: UserProfile) => void;
  onCancel: () => void;
}

// ── tiny helpers ───────────────────────────────────────────────────────────────
const field = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';
const label = 'block text-xs font-medium text-gray-600 mb-1';

function Label({ children }: { children: React.ReactNode }) {
  return <p className={label}>{children}</p>;
}
function Input({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} className={field} />;
}
function Textarea({ value, onChange, rows = 3, placeholder }: { value: string; onChange: (v: string) => void; rows?: number; placeholder?: string }) {
  return <textarea value={value} onChange={e => onChange(e.target.value)} rows={rows} placeholder={placeholder} className={`${field} resize-none`} />;
}

function SectionHeader({ title, onAdd, addLabel }: { title: string; onAdd?: () => void; addLabel?: string }) {
  return (
    <div className="flex items-center justify-between mb-3">
      <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">{title}</h3>
      {onAdd && (
        <button onClick={onAdd} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700 font-medium">
          <Plus className="w-3.5 h-3.5" /> {addLabel ?? 'Add'}
        </button>
      )}
    </div>
  );
}

function Card({ children, onRemove }: { children: React.ReactNode; onRemove: () => void }) {
  return (
    <div className="border border-gray-200 rounded-lg p-4 space-y-2.5 relative group">
      <button
        onClick={onRemove}
        className="absolute top-2 right-2 p-1 text-gray-300 hover:text-red-500 transition-colors rounded"
        title="Remove"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
      {children}
    </div>
  );
}

// ── Main editor ────────────────────────────────────────────────────────────────
export default function ProfileEditor({ profile, onSave, onCancel }: Props) {
  const [p, setP] = useState<UserProfile>(JSON.parse(JSON.stringify(profile))); // deep clone

  const set = <K extends keyof UserProfile>(key: K, val: UserProfile[K]) =>
    setP(prev => ({ ...prev, [key]: val }));

  // ── Experience ─────────────────────────────────────────────────────────────
  const setExp = (i: number, patch: Partial<WorkExperience>) =>
    set('experience', p.experience.map((e, idx) => idx === i ? { ...e, ...patch } : e));

  const addExp = () =>
    set('experience', [...p.experience, { company: '', title: '', startDate: '', endDate: '', location: '', bullets: [''], source: '' }]);

  const removeExp = (i: number) => set('experience', p.experience.filter((_, idx) => idx !== i));

  const setBullet = (ei: number, bi: number, val: string) =>
    setExp(ei, { bullets: p.experience[ei].bullets.map((b, idx) => idx === bi ? val : b) });

  const addBullet = (ei: number) =>
    setExp(ei, { bullets: [...p.experience[ei].bullets, ''] });

  const removeBullet = (ei: number, bi: number) =>
    setExp(ei, { bullets: p.experience[ei].bullets.filter((_, idx) => idx !== bi) });

  // ── Education ──────────────────────────────────────────────────────────────
  const setEdu = (i: number, patch: Partial<Education>) =>
    set('education', p.education.map((e, idx) => idx === i ? { ...e, ...patch } : e));

  const addEdu = () =>
    set('education', [...p.education, { institution: '', degree: '', field: '', graduationDate: '', gpa: '', honors: '', source: '' }]);

  const removeEdu = (i: number) => set('education', p.education.filter((_, idx) => idx !== i));

  // ── Skills ─────────────────────────────────────────────────────────────────
  const setSkill = (i: number, patch: Partial<SkillGroup>) =>
    set('skills', p.skills.map((s, idx) => idx === i ? { ...s, ...patch } : s));

  const addSkill = () =>
    set('skills', [...p.skills, { category: '', items: [], source: '' }]);

  const removeSkill = (i: number) => set('skills', p.skills.filter((_, idx) => idx !== i));

  // ── Projects ───────────────────────────────────────────────────────────────
  const setProject = (i: number, patch: Partial<Project>) =>
    set('projects', p.projects.map((pr, idx) => idx === i ? { ...pr, ...patch } : pr));

  const addProject = () =>
    set('projects', [...p.projects, { name: '', description: '', technologies: [], url: '', source: '' }]);

  const removeProject = (i: number) => set('projects', p.projects.filter((_, idx) => idx !== i));

  // ── Certifications ─────────────────────────────────────────────────────────
  const setCert = (i: number, patch: Partial<Certification>) =>
    set('certifications', p.certifications.map((c, idx) => idx === i ? { ...c, ...patch } : c));

  const addCert = () =>
    set('certifications', [...p.certifications, { name: '', issuer: '', date: '', source: '' }]);

  const removeCert = (i: number) => set('certifications', p.certifications.filter((_, idx) => idx !== i));

  // ── Save ───────────────────────────────────────────────────────────────────
  const handleSave = () => {
    onSave({ ...p, lastUpdated: new Date().toISOString() });
  };

  return (
    <div className="space-y-5">
      {/* Sticky action bar */}
      <div className="flex items-center justify-between bg-white border border-gray-200 rounded-xl px-4 py-3 sticky top-0 z-10 shadow-sm">
        <span className="text-sm font-semibold text-gray-700">Editing Profile</span>
        <div className="flex gap-2">
          <button onClick={onCancel} className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50">
            <X className="w-3.5 h-3.5" /> Cancel
          </button>
          <button onClick={handleSave} className="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700">
            <Check className="w-3.5 h-3.5" /> Save changes
          </button>
        </div>
      </div>

      {/* ── Basic Info ── */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
        <SectionHeader title="Basic Information" />
        <div className="grid grid-cols-2 gap-3">
          <div><Label>Full Name</Label><Input value={p.name} onChange={v => set('name', v)} /></div>
          <div><Label>Current Title</Label><Input value={p.title} onChange={v => set('title', v)} /></div>
          <div><Label>Email</Label><Input value={p.email} onChange={v => set('email', v)} /></div>
          <div><Label>Phone</Label><Input value={p.phone} onChange={v => set('phone', v)} /></div>
          <div><Label>Location</Label><Input value={p.location} onChange={v => set('location', v)} /></div>
          <div><Label>LinkedIn URL</Label><Input value={p.linkedin ?? ''} onChange={v => set('linkedin', v)} placeholder="linkedin.com/in/…" /></div>
          <div className="col-span-2"><Label>Personal Website</Label><Input value={p.website ?? ''} onChange={v => set('website', v)} placeholder="yoursite.com" /></div>
        </div>
        <div><Label>Professional Summary</Label><Textarea value={p.summary} onChange={v => set('summary', v)} rows={3} /></div>
      </div>

      {/* ── Experience ── */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
        <SectionHeader title="Experience" onAdd={addExp} addLabel="Add role" />
        {p.experience.map((exp, i) => (
          <Card key={i} onRemove={() => removeExp(i)}>
            <div className="grid grid-cols-2 gap-2 pr-6">
              <div><Label>Job Title</Label><Input value={exp.title} onChange={v => setExp(i, { title: v })} /></div>
              <div><Label>Company</Label><Input value={exp.company} onChange={v => setExp(i, { company: v })} /></div>
              <div><Label>Start Date</Label><Input value={exp.startDate} onChange={v => setExp(i, { startDate: v })} placeholder="Jan 2022" /></div>
              <div><Label>End Date</Label><Input value={exp.endDate} onChange={v => setExp(i, { endDate: v })} placeholder="Present" /></div>
              <div className="col-span-2"><Label>Location</Label><Input value={exp.location} onChange={v => setExp(i, { location: v })} /></div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <Label>Bullet Points</Label>
                <button onClick={() => addBullet(i)} className="text-xs text-blue-600 hover:text-blue-700 flex items-center gap-0.5">
                  <Plus className="w-3 h-3" /> Add bullet
                </button>
              </div>
              <div className="space-y-1.5">
                {exp.bullets.map((b, bi) => (
                  <div key={bi} className="flex gap-1.5">
                    <span className="mt-2.5 text-gray-400 text-xs">•</span>
                    <input
                      value={b}
                      onChange={e => setBullet(i, bi, e.target.value)}
                      className={`${field} flex-1`}
                      placeholder="Achievement with quantified impact…"
                    />
                    {exp.bullets.length > 1 && (
                      <button onClick={() => removeBullet(i, bi)} className="text-gray-300 hover:text-red-400 mt-1.5">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
            {exp.source && (
              <p className="text-xs text-gray-400">Source: {exp.source}</p>
            )}
          </Card>
        ))}
      </div>

      {/* ── Education ── */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
        <SectionHeader title="Education" onAdd={addEdu} addLabel="Add degree" />
        {p.education.map((edu, i) => (
          <Card key={i} onRemove={() => removeEdu(i)}>
            <div className="grid grid-cols-2 gap-2 pr-6">
              <div className="col-span-2"><Label>Institution</Label><Input value={edu.institution} onChange={v => setEdu(i, { institution: v })} /></div>
              <div><Label>Degree</Label><Input value={edu.degree} onChange={v => setEdu(i, { degree: v })} placeholder="Bachelor of Science" /></div>
              <div><Label>Field of Study</Label><Input value={edu.field} onChange={v => setEdu(i, { field: v })} placeholder="Computer Science" /></div>
              <div><Label>Graduation Date</Label><Input value={edu.graduationDate} onChange={v => setEdu(i, { graduationDate: v })} placeholder="May 2020" /></div>
              <div><Label>GPA (optional)</Label><Input value={edu.gpa ?? ''} onChange={v => setEdu(i, { gpa: v })} placeholder="3.8" /></div>
              <div className="col-span-2"><Label>Honors (optional)</Label><Input value={edu.honors ?? ''} onChange={v => setEdu(i, { honors: v })} /></div>
            </div>
            {edu.source && <p className="text-xs text-gray-400">Source: {edu.source}</p>}
          </Card>
        ))}
      </div>

      {/* ── Skills ── */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
        <SectionHeader title="Skills" onAdd={addSkill} addLabel="Add category" />
        {p.skills.map((sg, i) => (
          <Card key={i} onRemove={() => removeSkill(i)}>
            <div className="pr-6 space-y-2">
              <div><Label>Category</Label><Input value={sg.category} onChange={v => setSkill(i, { category: v })} placeholder="Programming Languages" /></div>
              <div>
                <Label>Skills (comma-separated)</Label>
                <Input
                  value={sg.items.join(', ')}
                  onChange={v => setSkill(i, { items: v.split(',').map(s => s.trim()).filter(Boolean) })}
                  placeholder="Python, SQL, JavaScript"
                />
              </div>
            </div>
            {sg.source && <p className="text-xs text-gray-400">Source: {sg.source}</p>}
          </Card>
        ))}
      </div>

      {/* ── Projects ── */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
        <SectionHeader title="Projects" onAdd={addProject} addLabel="Add project" />
        {p.projects.map((pr, i) => (
          <Card key={i} onRemove={() => removeProject(i)}>
            <div className="pr-6 space-y-2">
              <div><Label>Project Name</Label><Input value={pr.name} onChange={v => setProject(i, { name: v })} /></div>
              <div><Label>Description</Label><Textarea value={pr.description} onChange={v => setProject(i, { description: v })} rows={2} /></div>
              <div><Label>Technologies (comma-separated)</Label><Input value={pr.technologies.join(', ')} onChange={v => setProject(i, { technologies: v.split(',').map(s => s.trim()).filter(Boolean) })} /></div>
              <div><Label>URL (optional)</Label><Input value={pr.url ?? ''} onChange={v => setProject(i, { url: v })} /></div>
            </div>
            {pr.source && <p className="text-xs text-gray-400">Source: {pr.source}</p>}
          </Card>
        ))}
      </div>

      {/* ── Certifications ── */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
        <SectionHeader title="Certifications" onAdd={addCert} addLabel="Add certification" />
        {p.certifications.map((cert, i) => (
          <Card key={i} onRemove={() => removeCert(i)}>
            <div className="grid grid-cols-2 gap-2 pr-6">
              <div className="col-span-2"><Label>Certification Name</Label><Input value={cert.name} onChange={v => setCert(i, { name: v })} /></div>
              <div><Label>Issuer</Label><Input value={cert.issuer} onChange={v => setCert(i, { issuer: v })} /></div>
              <div><Label>Date</Label><Input value={cert.date} onChange={v => setCert(i, { date: v })} placeholder="Jan 2023" /></div>
            </div>
            {cert.source && <p className="text-xs text-gray-400">Source: {cert.source}</p>}
          </Card>
        ))}
      </div>

      {/* ── Languages ── */}
      <div className="bg-white border border-gray-200 rounded-xl p-5">
        <SectionHeader title="Languages" />
        <Input
          value={p.languages.join(', ')}
          onChange={v => set('languages', v.split(',').map(s => s.trim()).filter(Boolean))}
          placeholder="English, Mandarin, Spanish"
        />
      </div>

      {/* Bottom save bar */}
      <div className="flex justify-end gap-2 pb-4">
        <button onClick={onCancel} className="flex items-center gap-1.5 px-4 py-2 text-sm text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50">
          <X className="w-3.5 h-3.5" /> Cancel
        </button>
        <button onClick={handleSave} className="flex items-center gap-1.5 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700">
          <Check className="w-3.5 h-3.5" /> Save changes
        </button>
      </div>
    </div>
  );
}
