/**
 * Converts markdown to HTML.
 * Special convention: " @@ " in any line renders as a flex row —
 *   left content normal, right content (date/location) right-aligned.
 * Example:  ### Software Engineer — Acme @@ San Francisco · 2021–Present
 */

function renderInline(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g,     '<em>$1</em>')
    // Single-pass auto-linker: email alternative is tested first at every position,
    // so "john@gmail.com" is consumed whole — "gmail.com" is never visited separately.
    .replace(
      /\b([\w.+\-]+@[\w\-]+\.[\w.]{2,})\b|\b((?:[\w\-]+\.)+(?:com|io|co|net|org|dev|me|ai|app|edu|ac|uk|ca|de|fr|jp|cn|au)(?:\/[\w\-./?=%&+#@]*)?)\b/g,
      (_, email, url) =>
        email
          ? `<a href="mailto:${email}">${email}</a>`
          : `<a href="https://${url}">${url}</a>`,
    );
}

export function markdownToHtml(md: string): string {
  const lines  = md.split('\n');
  const output: string[] = [];

  for (const raw of lines) {
    const line = raw.trimEnd();

    // ── @@ flex-header (right-aligned date / location) ─────────────────
    if (line.includes(' @@ ')) {
      const atPos  = line.indexOf(' @@ ');
      const left   = line.slice(0, atPos);
      const right  = line.slice(atPos + 4);
      const level  = left.match(/^(#{1,6})\s/)?.[1].length ?? 0;
      const inner  = left.replace(/^#{1,6}\s*/, '');
      const tag    = level === 1 ? 'h1'
                   : level === 2 ? 'h2'
                   : level === 3 ? 'h3'
                   : 'p';
      output.push(
        `<${tag} class="flex-header">` +
        `<span>${renderInline(inner)}</span>` +
        `<span class="date-right">${renderInline(right)}</span>` +
        `</${tag}>`,
      );
      continue;
    }

    // ── Standard markdown ────────────────────────────────────────────────
    if (line.startsWith('# '))   { output.push(`<h1>${renderInline(line.slice(2).trim())}</h1>`);  continue; }
    if (line.startsWith('## '))  { output.push(`<h2>${renderInline(line.slice(3).trim())}</h2>`);  continue; }
    if (line.startsWith('### ')) { output.push(`<h3>${renderInline(line.slice(4).trim())}</h3>`);  continue; }
    if (/^[•\-\*]\s/.test(line)) { output.push(`<li>${renderInline(line.slice(2).trim())}</li>`); continue; }
    if (/^[-=*]{3,}$/.test(line.trim())) { output.push('<hr>');       continue; }
    if (line.trim() === '')               { output.push('<p-gap>');    continue; }
    output.push(`<p>${renderInline(line)}</p>`);
  }

  return output.join('\n')
    // Wrap consecutive <li> in <ul>
    .replace(/(<li>[^]*?<\/li>\n?)+/g, m => `<ul>${m}</ul>`)
    // Remove paragraph-gap placeholders (blank lines become small spacers)
    .replace(/<p-gap>/g, '<div class="gap"></div>');
}
