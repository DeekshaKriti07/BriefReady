export type UrlValidationResult =
  | { ok: true; url: string; hostname: string }
  | { ok: false; reason: string };

function isPrivateIpv4(host: string): boolean {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!match) return false;
  const octets = match.slice(1).map(Number);
  if (octets.some(o => o < 0 || o > 255)) return false;
  const [a, b] = octets as [number, number, number, number];
  if (a === 127 || a === 0) return true; // loopback / unspecified
  if (a === 10) return true; // RFC1918
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 168) return true; // RFC1918
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  return false;
}

function isLocalOrPrivateIpv6(host: string): boolean {
  const clean = host.replace(/^\[|\]$/g, '').toLowerCase();
  return (
    clean === '::1' ||
    clean === '::' ||
    clean.startsWith('fe80:') ||
    clean.startsWith('fc') ||
    clean.startsWith('fd') ||
    clean.startsWith('::ffff:127.') ||
    clean.startsWith('::ffff:10.') ||
    clean.startsWith('::ffff:192.168.') ||
    clean.startsWith('::ffff:169.254.')
  );
}

/**
 * SSRF-shaped live URL guard (INV-6).
 * Rejects localhost, loopback, RFC1918 private ranges, link-local metadata
 * addresses, non-http(s) schemes, and embedded credentials.
 */
export function validateLiveUrl(raw: string): UrlValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, reason: 'Enter a public http:// or https:// URL first.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'URL is malformed and cannot be parsed.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      ok: false,
      reason: `Scheme "${parsed.protocol}" is blocked. Only public http:// or https:// URLs are allowed.`,
    };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'URLs with embedded credentials are blocked.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost')) {
    return { ok: false, reason: `Host "${host}" is blocked (localhost is not permitted).` };
  }
  if (isPrivateIpv4(host) || isLocalOrPrivateIpv6(host)) {
    return {
      ok: false,
      reason: `IP address "${host}" is blocked (loopback, private RFC1918, or link-local range).`,
    };
  }

  return { ok: true, url: parsed.toString(), hostname: host };
}

/**
 * Validates HTTP metadata from a live URL probe (redirect loops / non-HTML).
 */
export function validateLiveResponseMeta(meta: {
  contentType?: string;
  redirectCount?: number;
  maxRedirects?: number;
}): UrlValidationResult {
  const limit = meta.maxRedirects ?? 5;
  if ((meta.redirectCount ?? 0) > limit) {
    return { ok: false, reason: 'Live URL rejected: redirect loop detected.' };
  }
  const ct = meta.contentType?.split(';')[0]?.trim().toLowerCase();
  if (ct && ct !== 'text/html' && ct !== 'application/xhtml+xml') {
    return {
      ok: false,
      reason: `Live URL rejected: expected text/html content, received "${ct}".`,
    };
  }
  return { ok: true, url: '', hostname: '' };
}
