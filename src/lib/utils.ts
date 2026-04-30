// ── Source number colour palette ───────────────────────────────────────────────
// Each uploaded file number gets a distinct, stable colour.
// bg: light tint for the badge background; border: the accent colour; color: text colour.
// Uses rgba so the circle feels light but the hue is still recognisable.
export interface NumberColor { bg: string; border: string; color: string }

const PALETTE: NumberColor[] = [
  { bg: 'rgba(59,130,246,0.15)',  border: '#3b82f6', color: '#1e3a5f' },  // blue    #1
  { bg: 'rgba(249,115,22,0.15)', border: '#f97316', color: '#7c2d12' },  // orange  #2
  { bg: 'rgba(16,185,129,0.15)', border: '#10b981', color: '#064e3b' },  // emerald #3
  { bg: 'rgba(244,63,94,0.15)',  border: '#f43f5e', color: '#881337' },  // rose    #4
  { bg: 'rgba(245,158,11,0.15)', border: '#f59e0b', color: '#78350f' },  // amber   #5
  { bg: 'rgba(20,184,166,0.15)', border: '#14b8a6', color: '#134e4a' },  // teal    #6
  { bg: 'rgba(236,72,153,0.15)', border: '#ec4899', color: '#831843' },  // pink    #7
  { bg: 'rgba(99,102,241,0.15)', border: '#6366f1', color: '#312e81' },  // indigo  #8
];

/** Returns inline-style-ready CSS colour values for a file sequence number. */
export function getNumberColor(n: number): NumberColor {
  return PALETTE[(n - 1) % PALETTE.length];
}

// LinkedIn / 3rd-party sources always get purple (solid, rectangular badge)
export const THIRD_PARTY_COLOR = { bg: '#8b5cf6', color: '#fff' }; // violet-500

export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result.split(',')[1]);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function getMediaType(file: File): string {
  if (file.type) return file.type;
  const ext = file.name.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'pdf': return 'application/pdf';
    case 'png': return 'image/png';
    case 'jpg':
    case 'jpeg': return 'image/jpeg';
    case 'webp': return 'image/webp';
    default: return 'text/plain';
  }
}
