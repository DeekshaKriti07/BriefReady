export interface SanitizedSandboxDocument {
  html: string;
  blockedExternalRefs: string[];
  strippedScripts: number;
  title: string;
}

function resolveRelativeArchivePath(baseFile: string, rel: string): string {
  const cleanRel = rel.split('#')[0]!.split('?')[0]!.trim();
  const baseDir = baseFile.includes('/') ? baseFile.slice(0, baseFile.lastIndexOf('/')) : '';
  const combined = cleanRel.startsWith('/')
    ? cleanRel.slice(1)
    : baseDir
      ? `${baseDir}/${cleanRel}`
      : cleanRel;
  const parts: string[] = [];
  for (const seg of combined.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (parts.length) parts.pop();
    } else {
      parts.push(seg);
    }
  }
  return parts.join('/');
}

function guessMime(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.css')) return 'text/css';
  return 'application/octet-stream';
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Sanitizes uploaded HTML/archive content for sandboxed srcdoc rendering (INV-1).
 * Strips all executable scripts/handlers and blocks external network references.
 */
export function sanitizeHtmlForSandbox(
  rawHtml: string,
  entryPath = 'index.html',
  archiveEntries?: ReadonlyMap<string, Uint8Array>,
): SanitizedSandboxDocument {
  const blockedExternalRefs: string[] = [];
  let strippedScripts = 0;
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, 'text/html');

  // Strip all script elements (inline or external) so uploaded code cannot execute.
  for (const script of Array.from(doc.querySelectorAll('script'))) {
    const src = script.getAttribute('src');
    if (src && /^https?:|^\/\//i.test(src.trim())) {
      blockedExternalRefs.push(src.trim());
    }
    strippedScripts++;
    script.remove();
  }

  // Strip meta refresh / CSP overrides.
  for (const meta of Array.from(doc.querySelectorAll('meta[http-equiv]'))) {
    meta.remove();
  }

  // Strip inline event handlers and javascript: URLs; resolve local archive assets.
  for (const el of Array.from(doc.querySelectorAll('*'))) {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on')) {
        el.removeAttribute(attr.name);
        strippedScripts++;
      } else if (
        (name === 'href' || name === 'src' || name === 'action') &&
        /^\s*javascript:/i.test(attr.value)
      ) {
        el.removeAttribute(attr.name);
        strippedScripts++;
      }
    }
  }

  // Handle external or local stylesheets.
  const decoder = new TextDecoder('utf-8', { fatal: false });
  for (const link of Array.from(doc.querySelectorAll('link[rel~="stylesheet"]'))) {
    const href = link.getAttribute('href')?.trim() ?? '';
    if (!href) continue;
    if (/^https?:|^\/\//i.test(href)) {
      blockedExternalRefs.push(href);
      link.remove();
      continue;
    }
    if (archiveEntries) {
      const resolved = resolveRelativeArchivePath(entryPath, href);
      const cssBytes = archiveEntries.get(resolved);
      if (cssBytes) {
        const style = doc.createElement('style');
        style.textContent = decoder.decode(cssBytes);
        link.replaceWith(style);
        continue;
      }
    }
    link.remove();
  }

  // Handle images: block external URLs or inline from archive.
  for (const img of Array.from(doc.querySelectorAll('img[src]'))) {
    const src = img.getAttribute('src')?.trim() ?? '';
    if (!src || src.startsWith('data:')) continue;
    if (/^https?:|^\/\//i.test(src)) {
      blockedExternalRefs.push(src);
      img.removeAttribute('src');
      img.setAttribute('alt', (img.getAttribute('alt') ?? 'Image') + ' [external URL blocked]');
      continue;
    }
    if (archiveEntries) {
      const resolved = resolveRelativeArchivePath(entryPath, src);
      const imgBytes = archiveEntries.get(resolved);
      if (imgBytes) {
        img.setAttribute('src', `data:${guessMime(resolved)};base64,${toBase64(imgBytes)}`);
      }
    }
  }

  // Inject strict sandbox CSP into <head>.
  const head = doc.head ?? doc.documentElement;
  const cspMeta = doc.createElement('meta');
  cspMeta.setAttribute('http-equiv', 'Content-Security-Policy');
  cspMeta.setAttribute(
    'content',
    "default-src 'none'; style-src 'unsafe-inline' data: blob:; img-src data: blob:; font-src data: blob:; script-src 'none'; connect-src 'none'; form-action 'none'; base-uri 'none'",
  );
  head.prepend(cspMeta);

  const title = doc.title?.trim() || entryPath;
  const html = '<!doctype html>\n' + doc.documentElement.outerHTML;
  return { html, blockedExternalRefs, strippedScripts, title };
}
