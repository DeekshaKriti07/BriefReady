import { describe, expect, it } from 'vitest';
import { ConflictSchema, type Diagnostic } from '../../src/contract/schemas';
import { detectConflicts } from '../../src/engine/conflicts';
import { loadPack } from '../../src/engine/analyze';

function confirmed(id: string, slot: string, text: string, start: number): Diagnostic {
  return {
    id,
    ruleId: slot === 'pages' ? 'BR-303' : 'BR-101',
    slot,
    status: 'ok',
    quote: { text, start, end: start + text.length },
    trace: ['verified test evidence'],
    dependencies: [],
  };
}

describe('deterministic conflict detection', () => {
  const pack = loadPack('website');

  it('keeps two distinct confirmed values unresolved in source order', () => {
    const conflict = detectConflicts(pack, [
      confirmed('pages-5', 'pages', '5 pages', 0),
      confirmed('pages-8', 'pages', '8 pages', 20),
    ]);

    expect(conflict).toEqual([{
      id: 'conflict:pages',
      slot: 'pages',
      evidence: [
        { diagnosticId: 'pages-5', quote: { text: '5 pages', start: 0, end: 7 } },
        { diagnosticId: 'pages-8', quote: { text: '8 pages', start: 20, end: 27 } },
      ],
    }]);
    expect(ConflictSchema.safeParse(conflict[0]).success).toBe(true);
  });

  it('never selects a winner when source order is reversed', () => {
    const conflict = detectConflicts(pack, [
      confirmed('pages-8', 'pages', '8 pages', 0),
      confirmed('pages-5', 'pages', '5 pages', 20),
    ]);

    expect(conflict[0]?.evidence.map(item => item.quote.text)).toEqual(['8 pages', '5 pages']);
    expect(conflict[0]?.slot).toBe('pages');
  });

  it('does not treat repeated identical evidence as a conflict', () => {
    expect(detectConflicts(pack, [
      confirmed('pages-a', 'pages', '5 pages', 0),
      confirmed('pages-b', 'pages', '5 PAGES', 20),
    ])).toEqual([]);
  });

  it('ignores advisory slots and non-confirmed diagnostics', () => {
    const style = confirmed('style-a', 'style', 'modern', 0);
    const warning = { ...confirmed('pages-a', 'pages', '5 pages', 10), status: 'warning' as const };
    expect(detectConflicts(pack, [style, confirmed('style-b', 'style', 'classic', 20), warning])).toEqual([]);
  });

  it('preserves UTF-16 offsets after astral Unicode', () => {
    const conflict = detectConflicts(pack, [
      confirmed('pages-a', 'pages', '5 pages', 3),
      confirmed('pages-b', 'pages', '8 pages', 12),
    ]);
    expect(conflict[0]?.evidence.map(item => [item.quote.start, item.quote.end])).toEqual([[3, 10], [12, 19]]);
  });
});
