import { findPdfPagesForSpan, type PdfPageSpan } from '../contract/schemas';

export type EvidenceEligibility = 'pending_review' | 'accepted' | 'rejected' | 'needs_review';

export type EvidenceRef = {
  sourceId: string;
  quote: {
    text: string;
    start: number;
    end: number;
  };
  line?: number;
  paragraph?: number;
  pages?: number[];
};

export type EvidenceSource = {
  id: string;
  text: string;
  eligibility: EvidenceEligibility;
  pages?: readonly PdfPageSpan[];
};

export type VerifiedEvidence = {
  sourceId: string;
  quote: {
    text: string;
    start: number;
    end: number;
  };
  line: number;
  paragraph: number;
  pages?: number[];
};

export function computeLineAndParagraph(text: string, offset: number): { line: number; paragraph: number } {
  const clamped = Math.max(0, Math.min(offset, text.length));
  const prefix = text.slice(0, clamped);
  let line = 1;
  for (let i = 0; i < prefix.length; i++) {
    const ch = prefix.charCodeAt(i);
    if (ch === 13) {
      line++;
      if (prefix.charCodeAt(i + 1) === 10) i++;
    } else if (ch === 10) {
      line++;
    }
  }
  const normalizedPrefix = prefix.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const paragraph = normalizedPrefix.split(/\n[ \t]*\n/).length;
  return { line, paragraph };
}

export function assertEvidence(
  source: EvidenceSource,
  evidence: EvidenceRef,
): VerifiedEvidence {
  if (source.id !== evidence.sourceId) {
    throw new Error(`Evidence source mismatch: expected ${source.id}, got ${evidence.sourceId}`);
  }
  if (source.eligibility !== 'accepted') {
    throw new Error(`Source ${source.id} is not accepted (eligibility: ${source.eligibility})`);
  }
  const { text, start, end } = evidence.quote;
  if (!text.length || !Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start || end > source.text.length) {
    throw new Error('Evidence quote offsets are out of bounds.');
  }
  if (end - start !== text.length) {
    throw new Error('Evidence quote UTF-16 span length mismatch.');
  }
  if (source.text.slice(start, end) !== text) {
    throw new Error('Evidence quote does not match exact source substring.');
  }
  const { line, paragraph } = computeLineAndParagraph(source.text, start);
  if (evidence.line !== undefined && evidence.line !== line) {
    throw new Error(`Evidence line mismatch: expected ${line}, got ${evidence.line}`);
  }
  if (evidence.paragraph !== undefined && evidence.paragraph !== paragraph) {
    throw new Error(`Evidence paragraph mismatch: expected ${paragraph}, got ${evidence.paragraph}`);
  }
  let pages: number[] | undefined;
  if (source.pages) {
    pages = findPdfPagesForSpan(evidence.quote, source.pages);
    if (evidence.pages !== undefined) {
      if (evidence.pages.length !== pages.length || evidence.pages.some((p, i) => p !== pages![i])) {
        throw new Error('Evidence PDF pages do not match source page spans.');
      }
    }
  }
  return {
    sourceId: source.id,
    quote: { text, start, end },
    line,
    paragraph,
    ...(pages !== undefined ? { pages } : {}),
  };
}

export function tryAssertEvidence(
  source: EvidenceSource,
  evidence: EvidenceRef,
): VerifiedEvidence | undefined {
  try {
    return assertEvidence(source, evidence);
  } catch {
    return undefined;
  }
}
