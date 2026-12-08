import { describe, expect, it } from 'vitest';
import { SourceRecordSchema } from '../../src/contract/schemas';
import { analyze } from '../../src/engine/analyze';
import { mayUseEvidence, type InboxEntry } from '../../src/ui/evidence-inbox';
import type { ExtractionResult } from '../../src/contract/schemas';

describe('source identity, eligibility, and pack-version tracking', () => {
  it('validates SourceRecordSchema for typed, attachment, and reply roles', () => {
    const req = SourceRecordSchema.parse({
      id: 'src:request:1',
      role: 'request',
      format: 'typed',
      eligibility: 'accepted',
      text: 'Build a website',
      revisionIntroduced: 1,
    });
    expect(req.eligibility).toBe('accepted');

    const att = SourceRecordSchema.parse({
      id: 'src:attachment:1',
      role: 'attachment',
      filename: 'brief.pdf',
      format: 'pdf',
      eligibility: 'pending_review',
      text: '5 pages',
      revisionIntroduced: 1,
      pages: [{ page: 1, start: 0, end: 7, hasText: true }],
    });
    expect(att.eligibility).toBe('pending_review');
  });

  it('tracks packVersion in analyze() output', () => {
    const res = analyze('Build a modern website quickly');
    expect(res.packId).toBe('website');
    expect(res.packVersion).toBeTruthy();
  });

  it('blocks pending_review, rejected, and needs_review inbox entries from becoming evidence', () => {
    const extraction = { trust: 'text-layer' } as ExtractionResult;
    const entry: InboxEntry = {
      id: 'inbox-1',
      filename: 'spec.txt',
      size: 20,
      text: 'website. 5 pages.',
      reviewed: false,
      eligibility: 'pending_review',
      used: false,
      extraction,
    };
    expect(mayUseEvidence(entry)).toBe(false);
    entry.eligibility = 'rejected';
    expect(mayUseEvidence(entry)).toBe(false);
    entry.eligibility = 'needs_review';
    expect(mayUseEvidence(entry)).toBe(false);
    entry.eligibility = 'accepted';
    entry.reviewed = true;
    expect(mayUseEvidence(entry)).toBe(true);
  });
});
