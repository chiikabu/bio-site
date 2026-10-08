// a very small, very safe markup for text that comes from the admin panel or telegram.
// everything is escaped first; the only things that turn into html are:
//   *italic*   `code`   [label](https://link)   bare https://links
// blank lines split paragraphs.

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

// only http(s) and mailto, and only absolute urls
export function safeUrl(u) {
  try {
    const url = new URL(String(u).trim());
    return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

const TOKENS =
  /\[([^\]\n]{1,200})\]\(([^)\s]{1,500})\)|`([^`\n]{1,200})`|\*([^*\n]{1,300})\*|(https?:\/\/[^\s<>()]*[^\s<>().,;:!?'"])/g;

export function inline(src) {
  const s = String(src ?? '');
  let out = '';
  let last = 0;
  TOKENS.lastIndex = 0;
  for (let m; (m = TOKENS.exec(s)); ) {
    out += esc(s.slice(last, m.index));
    if (m[1] !== undefined) {
      const url = safeUrl(m[2]);
      out += url ? `<a href="${esc(url)}">${esc(m[1])}</a>` : esc(m[0]);
    } else if (m[3] !== undefined) {
      out += `<code>${esc(m[3])}</code>`;
    } else if (m[4] !== undefined) {
      out += `<i>${esc(m[4])}</i>`;
    } else {
      const url = safeUrl(m[5]);
      const label = m[5].replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
      out += url ? `<a href="${esc(url)}">${esc(label)}</a>` : esc(m[5]);
    }
    last = TOKENS.lastIndex;
  }
  return out + esc(s.slice(last));
}

export function block(src) {
  return String(src ?? '')
    .trim()
    .split(/\n\s*\n/)
    .filter((p) => p.trim())
    .map((p) => `<p>${inline(p.trim()).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

// plain text version, for places like aria labels and telegram replies
export function plain(src) {
  return String(src ?? '')
    .replace(/\[([^\]\n]+)\]\([^)\s]+\)/g, '$1')
    .replace(/[`*]/g, '');
}
