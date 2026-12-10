import type { Analysis } from '../contract/schemas';

export type DeliveryStatus = 'Delivered' | 'Partial' | 'Absent';

export interface DeliveryLocator {
  selector: string;
  href?: string;
  textSnippet: string;
  source: 'verifier' | 'mapping-ledger';
}

export interface DeliveryCheckItem {
  id: string;
  label: string;
  requirementText: string;
  status: DeliveryStatus;
  glyph: '✓' | '~' | '!';
  reason: string;
  locator?: DeliveryLocator;
}

export interface DeliveryVerificationResult {
  items: DeliveryCheckItem[];
  verifiedCount: number;
  totalCount: number;
  summaryText: string;
}

export interface MappingLedgerEntry {
  id: string;
  briefItemId?: string;
  referenceLocator: string;
  referenceText: string;
  deliveryLocator: string;
  deliveryText: string;
  createdAt: string;
  author: 'human';
}

export interface ChangeRequestRecord {
  id: string;
  pane: 'reference' | 'delivery';
  tier: 'Anchored' | 'Approximate';
  locator: string;
  text: string;
  createdAt: string;
}

const SYNONYM_EQUIVALENTS: Record<string, string[]> = {
  booking: ['reserve', 'reservation', 'appointment', 'schedule', 'table'],
  contact: ['reach us', 'get in touch', 'message', 'enquiry', 'inquiry'],
  pricing: ['plans', 'rates', 'packages', 'cost', 'fees'],
  gallery: ['portfolio', 'showcase', 'photos', 'work'],
  blog: ['journal', 'articles', 'news', 'posts'],
};

function cssEscapeSimple(value: string): string {
  return value.replace(/([^a-zA-Z0-9_-])/g, '\\$1');
}

export function buildElementLocator(el: Element): string {
  if (el.id) return `#${cssEscapeSimple(el.id)}`;
  const tag = el.tagName.toLowerCase();
  const href = el.getAttribute('href');
  if (tag === 'a' && href && !href.startsWith('javascript:')) {
    return `a[href="${href.replace(/"/g, '\\"')}"]`;
  }
  const parts: string[] = [];
  let cur: Element | null = el;
  while (cur && cur.tagName.toLowerCase() !== 'html') {
    const t = cur.tagName.toLowerCase();
    if (cur.id) {
      parts.unshift(`#${cssEscapeSimple(cur.id)}`);
      break;
    }
    const parent: Element | null = cur.parentElement;
    if (parent) {
      const sameTag = Array.from(parent.children).filter(c => c.tagName === cur!.tagName);
      if (sameTag.length > 1) {
        parts.unshift(`${t}:nth-of-type(${sameTag.indexOf(cur) + 1})`);
      } else {
        parts.unshift(t);
      }
    } else {
      parts.unshift(t);
    }
    cur = parent;
  }
  return parts.join(' > ') || tag;
}

function findExactElement(doc: Document, keywords: string[]): { el: Element; text: string } | null {
  const candidates = Array.from(
    doc.querySelectorAll('h1, h2, h3, nav a, main a, button, form, section, [role="main"], footer'),
  );
  for (const el of candidates) {
    const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    const href = el.getAttribute('href') ?? '';
    const hay = `${text} ${href}`.toLowerCase();
    if (keywords.some(k => hay.includes(k))) {
      return { el, text: text.slice(0, 120) || href };
    }
  }
  return null;
}

function findSynonymElement(doc: Document, primaryTerms: string[]): { el: Element; text: string; synonym: string } | null {
  const synonyms: string[] = [];
  for (const term of primaryTerms) {
    const extra = SYNONYM_EQUIVALENTS[term];
    if (extra) synonyms.push(...extra);
  }
  if (!synonyms.length) return null;
  const candidates = Array.from(doc.querySelectorAll('h1, h2, h3, nav a, main a, button, form, section'));
  for (const el of candidates) {
    const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    const href = el.getAttribute('href') ?? '';
    const hay = `${text} ${href}`.toLowerCase();
    const matched = synonyms.find(s => hay.includes(s));
    if (matched) {
      return { el, text: text.slice(0, 120) || href, synonym: matched };
    }
  }
  return null;
}

function extractTargetRequirements(analysis?: Analysis): Array<{ id: string; label: string; text: string }> {
  if (!analysis) {
    return [
      { id: 'deliverable', label: 'Deliverable', text: 'Website deliverable' },
      { id: 'features', label: 'Primary feature', text: 'Requested feature or form' },
    ];
  }
  const items: Array<{ id: string; label: string; text: string }> = [];
  for (const field of analysis.brief.fields) {
    if (field.status !== 'settled') continue;
    if (field.slot === 'deliverable') {
      items.push({ id: 'deliverable', label: 'Deliverable', text: field.value });
    } else if (field.slot === 'pages') {
      items.push({ id: 'pages', label: 'Pages', text: field.value });
    } else if (field.slot === 'features') {
      for (const [i, feat] of field.value.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean).entries()) {
        items.push({ id: `feature-${i}`, label: 'Feature', text: feat });
      }
    } else if (field.slot === 'deadline') {
      items.push({ id: 'deadline', label: 'Deadline', text: field.value });
    }
  }
  for (const [i, item] of analysis.brief.checklist.entries()) {
    if (!items.some(existing => existing.text.toLowerCase() === item.text.toLowerCase())) {
      items.push({ id: `check-${i}`, label: 'Checklist', text: item.text });
    }
  }
  if (!items.some(i => i.id === 'deliverable')) {
    items.unshift({ id: 'deliverable', label: 'Deliverable', text: 'Primary deliverable' });
  }
  return items;
}

function finalizeItem(
  id: string,
  label: string,
  requirementText: string,
  status: DeliveryStatus,
  reason: string,
  locator?: DeliveryLocator,
): DeliveryCheckItem {
  // INV-5: No locator => no Delivered label; falls back to Partial, needs human check.
  if (status === 'Delivered' && (!locator || !locator.selector.trim())) {
    return {
      id,
      label,
      requirementText,
      status: 'Partial',
      glyph: '~',
      reason: 'Partial, needs human check (missing replayable locator).',
    };
  }
  return {
    id,
    label,
    requirementText,
    status,
    glyph: status === 'Delivered' ? '✓' : status === 'Partial' ? '~' : '!',
    reason,
    locator,
  };
}

/**
 * Deterministic Structure Verifier (INV-5, INV-7, INV-18).
 * Consumes human-authored MappingLedger entries when present, and falls back
 * to Partial when a feature appears renamed rather than exact.
 */
export function verifyDeliveryAgainstBrief(
  analysis: Analysis | undefined,
  doc: Document | null,
  ledger: readonly MappingLedgerEntry[] = [],
): DeliveryVerificationResult {
  const targets = extractTargetRequirements(analysis);
  const items: DeliveryCheckItem[] = [];

  for (const target of targets) {
    if (!doc) {
      items.push(
        finalizeItem(
          target.id,
          target.label,
          target.text,
          'Absent',
          'No delivery HTML document is loaded to inspect.',
        ),
      );
      continue;
    }

    // 1. Check human-authored Mapping Ledger first (§7.0 / INV-18).
    const mapped = ledger.find(entry => {
      if (entry.briefItemId === target.id) return true;
      const reqLower = target.text.toLowerCase();
      const refLower = entry.referenceText.toLowerCase();
      return refLower && (reqLower.includes(refLower) || refLower.includes(reqLower));
    });
    if (mapped) {
      const found = doc.querySelector(mapped.deliveryLocator);
      if (found) {
        items.push(
          finalizeItem(
            target.id,
            target.label,
            target.text,
            'Delivered',
            `Verified via human Mapping Ledger entry (${mapped.deliveryLocator}).`,
            {
              selector: mapped.deliveryLocator,
              textSnippet: (found.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 120),
              source: 'mapping-ledger',
            },
          ),
        );
        continue;
      }
    }

    // 2. Deterministic rule-based DOM matching.
    if (target.id === 'deliverable') {
      const heading = doc.querySelector('h1, header h2, main h1, title');
      if (heading && (heading.textContent ?? '').trim()) {
        const selector = buildElementLocator(heading);
        items.push(
          finalizeItem(
            target.id,
            target.label,
            target.text,
            'Delivered',
            `Primary deliverable structure found at ${selector}.`,
            {
              selector,
              textSnippet: (heading.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 120),
              source: 'verifier',
            },
          ),
        );
      } else {
        items.push(
          finalizeItem(
            target.id,
            target.label,
            target.text,
            'Partial',
            'Partial, needs human check (no clear <h1> deliverable heading found).',
          ),
        );
      }
      continue;
    }

    if (target.id === 'pages') {
      const navLinks = Array.from(doc.querySelectorAll('nav a, header a'));
      const countMatch = /\d+/.exec(target.text);
      const expected = countMatch ? Number(countMatch[0]) : 1;
      if (navLinks.length >= expected && navLinks[0]) {
        const selector = buildElementLocator(navLinks[0]);
        items.push(
          finalizeItem(
            target.id,
            target.label,
            target.text,
            'Delivered',
            `Found ${navLinks.length} navigation links matching ${expected} requested pages.`,
            {
              selector,
              href: navLinks[0].getAttribute('href') ?? undefined,
              textSnippet: navLinks.map(a => a.textContent?.trim()).filter(Boolean).join(', ').slice(0, 120),
              source: 'verifier',
            },
          ),
        );
      } else if (navLinks.length > 0 && navLinks[0]) {
        items.push(
          finalizeItem(
            target.id,
            target.label,
            target.text,
            'Partial',
            `Partial, needs human check (found ${navLinks.length} nav links; brief specifies ${expected}).`,
            {
              selector: buildElementLocator(navLinks[0]),
              textSnippet: navLinks.map(a => a.textContent?.trim()).filter(Boolean).join(', ').slice(0, 120),
              source: 'verifier',
            },
          ),
        );
      } else {
        items.push(
          finalizeItem(
            target.id,
            target.label,
            target.text,
            'Absent',
            'No navigation links found for requested page structure.',
          ),
        );
      }
      continue;
    }

    const words = target.text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(w => w.length >= 3 && !['the', 'and', 'for', 'with', 'system', 'online'].includes(w));
    const exact = words.length ? findExactElement(doc, words) : null;
    if (exact) {
      const selector = buildElementLocator(exact.el);
      items.push(
        finalizeItem(
          target.id,
          target.label,
          target.text,
          'Delivered',
          `Matched "${target.text}" at ${selector}.`,
          {
            selector,
            href: exact.el.getAttribute('href') ?? undefined,
            textSnippet: exact.text,
            source: 'verifier',
          },
        ),
      );
      continue;
    }

    const synonym = words.length ? findSynonymElement(doc, words) : null;
    if (synonym) {
      const selector = buildElementLocator(synonym.el);
      items.push(
        finalizeItem(
          target.id,
          target.label,
          target.text,
          'Partial',
          `Partial, needs human check (found "${synonym.synonym}" at ${selector}; map in Mirror View to confirm).`,
          {
            selector,
            href: synonym.el.getAttribute('href') ?? undefined,
            textSnippet: synonym.text,
            source: 'verifier',
          },
        ),
      );
      continue;
    }

    items.push(
      finalizeItem(
        target.id,
        target.label,
        target.text,
        'Absent',
        `No matching structure or element found for "${target.text}".`,
      ),
    );
  }

  const verifiedCount = items.filter(i => i.status === 'Delivered').length;
  return {
    items,
    verifiedCount,
    totalCount: items.length,
    summaryText: `Delivery: ${verifiedCount} of ${items.length} verified`,
  };
}

/**
 * Formats Change Requests verbatim (INV-22). Never summarizes or rewords typed text.
 */
export function formatChangeRequestsExport(
  requests: readonly ChangeRequestRecord[],
  format: 'chat' | 'markdown' | 'text',
): string {
  if (format === 'markdown') {
    return requests
      .map(
        r =>
          `## Change Request (${r.pane} · ${r.tier})\n- Locator: \`${r.locator}\`\n- Created: ${r.createdAt}\n\n${r.text}`,
      )
      .join('\n\n---\n\n');
  }
  if (format === 'chat') {
    return requests
      .map(r => `[${r.pane.toUpperCase()} · ${r.tier} @ ${r.locator}]\n${r.text}`)
      .join('\n\n');
  }
  return requests
    .map(r => `${r.pane} (${r.tier}) | ${r.locator}\n${r.text}`)
    .join('\n\n');
}
