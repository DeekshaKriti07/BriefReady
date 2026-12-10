import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyze } from '../../src/engine/analyze';
import { validateLiveResponseMeta, validateLiveUrl } from '../../src/delivery/url-guard';
import {
  formatChangeRequestsExport,
  verifyDeliveryAgainstBrief,
  type ChangeRequestRecord,
  type MappingLedgerEntry,
} from '../../src/delivery/verifier';
import { inspectZipDirectory, parseZipArchive, selectEntryPoint } from '../../src/delivery/zip';

function fixtureBytes(name: string): Uint8Array {
  return new Uint8Array(readFileSync(join('fixtures/delivery-verifier', name)));
}

describe('Delivery Verifier — INV-2 & INV-3 archive safety', () => {
  it('INV-2: rejects zip-bomb-ratio, too-many-entries, single-huge-file, and deeply-nested-dirs before full decompression', async () => {
    await expect(parseZipArchive(fixtureBytes('zip-bomb-ratio.zip'))).rejects.toThrow(/200MB cap|zip-bomb/i);
    await expect(parseZipArchive(fixtureBytes('too-many-entries.zip'))).rejects.toThrow(/entry count/i);
    await expect(parseZipArchive(fixtureBytes('single-huge-file.zip'))).rejects.toThrow(/per-file cap/i);
    await expect(parseZipArchive(fixtureBytes('deeply-nested-dirs.zip'))).rejects.toThrow(/maximum path depth/i);
  });

  it('INV-3: rejects whole archive on path traversal, absolute path, null byte, or symlink', async () => {
    for (const file of [
      'path-traversal.zip',
      'absolute-path-entry.zip',
      'null-byte-name.zip',
      'symlink-entry.zip',
    ]) {
      expect(() => inspectZipDirectory(fixtureBytes(file)), file).toThrow(/Archive rejected/i);
    }
  });
});

describe('Delivery Verifier — INV-4 deterministic entry-point selection', () => {
  it('selects nested-dist/index.html unambiguously and asks user on multiple-index, no-index, and case-collision', async () => {
    const nested = await parseZipArchive(fixtureBytes('nested-dist.zip'));
    expect(selectEntryPoint(nested.paths)).toMatchObject({ kind: 'selected', path: 'dist/index.html' });

    const multi = await parseZipArchive(fixtureBytes('multiple-index.zip'));
    expect(selectEntryPoint(multi.paths).kind).toBe('ambiguous');

    const noIndex = await parseZipArchive(fixtureBytes('no-index-at-all.zip'));
    expect(selectEntryPoint(noIndex.paths).kind).toBe('ambiguous');

    const collision = await parseZipArchive(fixtureBytes('case-collision.zip'));
    expect(selectEntryPoint(collision.paths).kind).toBe('ambiguous');
  });
});

describe('Delivery Verifier — INV-6 SSRF-shaped live URL guard', () => {
  it('blocks localhost, loopback, metadata 169.254.169.254, file://, redirect loops, and non-HTML', () => {
    expect(validateLiveUrl('http://localhost:4173/').ok).toBe(false);
    expect(validateLiveUrl('http://127.0.0.1/').ok).toBe(false);
    expect(validateLiveUrl('http://169.254.169.254/latest/meta-data').ok).toBe(false);
    expect(validateLiveUrl('file:///etc/hosts').ok).toBe(false);
    expect(validateLiveUrl('https://example.com/demo').ok).toBe(true);

    expect(validateLiveResponseMeta({ redirectCount: 6 }).ok).toBe(false);
    expect(validateLiveResponseMeta({ contentType: 'application/octet-stream' }).ok).toBe(false);
    expect(validateLiveResponseMeta({ contentType: 'text/html; charset=utf-8' }).ok).toBe(true);
  });
});

describe('Delivery Verifier — INV-5, INV-7, INV-18 & INV-22', () => {
  it('requires a replayable locator for Delivered, flags renamed routes as Partial, and upgrades via human Mapping Ledger', () => {
    const analysis = analyze('Build a website. Features: online booking system, contact form.');
    const withoutDoc = verifyDeliveryAgainstBrief(analysis, null);
    expect(withoutDoc.items.every(i => i.status === 'Absent' && i.glyph === '!')).toBe(true);

    const h1El = { tagName: 'H1', id: '', textContent: 'Bistro', getAttribute: () => null, parentElement: null, children: [] };
    const reserveEl = { tagName: 'A', id: 'nav-reserve', textContent: 'Reserve a table', getAttribute: (k: string) => (k === 'href' ? '/reserve' : null), parentElement: null, children: [] };
    const renamedDoc = {
      querySelector(sel: string) {
        if (sel.includes('h1')) return h1El;
        if (sel === '#nav-reserve') return reserveEl;
        return null;
      },
      querySelectorAll(sel: string) {
        const list = [];
        if (sel.includes('h1')) list.push(h1El);
        if (sel.includes('nav a')) list.push(reserveEl);
        return list;
      },
    } as unknown as Document;

    const partialResult = verifyDeliveryAgainstBrief(analysis, renamedDoc, []);
    const bookingItem = partialResult.items.find(i => i.requirementText.toLowerCase().includes('booking'));
    expect(bookingItem?.status).toBe('Partial');
    expect(bookingItem?.glyph).toBe('~');

    // Now supply an explicit human-authored MappingLedgerEntry
    const ledger: MappingLedgerEntry[] = [
      {
        id: 'map-1',
        briefItemId: bookingItem!.id,
        referenceLocator: '#booking',
        referenceText: 'online booking system',
        deliveryLocator: '#nav-reserve',
        deliveryText: 'Reserve a table',
        createdAt: '2026-12-10T00:00:00Z',
        author: 'human',
      },
    ];
    const verifiedResult = verifyDeliveryAgainstBrief(analysis, renamedDoc, ledger);
    const upgraded = verifiedResult.items.find(i => i.id === bookingItem!.id);
    expect(upgraded?.status).toBe('Delivered');
    expect(upgraded?.glyph).toBe('✓');
    expect(upgraded?.locator?.source).toBe('mapping-ledger');
  });

  it('INV-22: exports verbatim change requests with quotes, line breaks, and non-ASCII unchanged', () => {
    const raw = 'Keep “Hero”\nChange ₹25,000 → ‘To be confirmed’ — line 2';
    const records: ChangeRequestRecord[] = [
      {
        id: 'cr-1',
        pane: 'delivery',
        tier: 'Anchored',
        locator: '#hero-title',
        text: raw,
        createdAt: '2026-12-10T00:00:00Z',
      },
    ];
    for (const fmt of ['chat', 'markdown', 'text'] as const) {
      const exported = formatChangeRequestsExport(records, fmt);
      expect(exported).toContain(raw);
    }
  });
});
