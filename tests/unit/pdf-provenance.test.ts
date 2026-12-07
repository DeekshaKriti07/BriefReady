import { afterEach, describe, expect, it, vi } from 'vitest';
import { DiagnosticSchema, ExtractionProvenanceSchema } from '../../src/contract/schemas';
import type { Diagnostic, ExtractionProvenance, ExtractionResult } from '../../src/contract/schemas';
import { analyze } from '../../src/engine/analyze';
import { applyPatch } from '../../src/patch/apply';
import { reviewRequest } from '../../src/patch/review';
import { buildJsonExport } from '../../src/ui/exports';
import {
  provenanceFromExtraction,
  provenanceOnAcknowledge,
  provenanceOnAnalyze,
  provenanceOnClear,
  provenanceOnManualEdit,
  provenanceOnPatch,
} from '../../src/ui/provenance';
import { diagnosticRow, renderResults, renderReview } from '../../src/ui/results';

/** Minimal DOM harness for exercising results.ts in Node Vitest without external DOM packages. */
function installMinimalDom() {
  const byId = new Map<string, FakeElement>();

  class FakeElement {
    tagName: string;
    className = '';
    _id = '';
    hidden = false;
    tabIndex = 0;
    textContent = '';
    value = '';
    type = '';
    htmlFor = '';
    rows = 0;
    disabled = false;
    checked = false;
    open = false;
    href = '';
    download = '';
    dataset: Record<string, string> = {};
    attributes = new Map<string, string>();
    children: FakeElement[] = [];
    listeners = new Map<string, Array<(e?: unknown) => void>>();

    constructor(tag: string) {
      this.tagName = tag.toUpperCase();
    }

    get id(): string {
      return this._id;
    }

    set id(val: string) {
      this._id = val;
      if (val) byId.set(val, this);
    }

    setAttribute(name: string, value: string): void {
      this.attributes.set(name, value);
    }

    getAttribute(name: string): string | null {
      return this.attributes.get(name) ?? null;
    }

    addEventListener(type: string, fn: (e?: unknown) => void): void {
      const list = this.listeners.get(type) ?? [];
      list.push(fn);
      this.listeners.set(type, list);
    }

    dispatchEvent(event: { type: string }): boolean {
      for (const fn of this.listeners.get(event.type) ?? []) fn(event);
      return true;
    }

    click(): void {
      this.dispatchEvent({ type: 'click' });
    }

    append(...nodes: FakeElement[]): void {
      this.children.push(...nodes);
    }

    prepend(...nodes: FakeElement[]): void {
      this.children.unshift(...nodes);
    }

    replaceChildren(...nodes: FakeElement[]): void {
      this.children = [...nodes];
    }

    remove(): void {
      /* no-op for detached anchor cleanup */
    }

    findAll(pred: (el: FakeElement) => boolean): FakeElement[] {
      const out: FakeElement[] = [];
      const walk = (el: FakeElement) => {
        if (pred(el)) out.push(el);
        for (const child of el.children) walk(child);
      };
      walk(this);
      return out;
    }
  }

  const body = new FakeElement('body');
  const ids = [
    'results',
    'stale-note',
    'review-count',
    'question-count',
    'readiness',
    'panel-review',
    'panel-brief',
    'panel-questions',
    'ignored',
  ];
  for (const id of ids) {
    const el = new FakeElement('div');
    el.id = id;
    body.append(el);
  }

  const fakeDoc = {
    body,
    createElement: (tag: string) => new FakeElement(tag),
    querySelector: (selector: string) => {
      if (selector.startsWith('#')) return byId.get(selector.slice(1)) ?? null;
      return null;
    },
  };

  vi.stubGlobal('document', fakeDoc);
  return { FakeElement, byId };
}

function makePdfExtraction(pageTexts: string[]): ExtractionResult {
  const pages: NonNullable<ExtractionResult['metadata']['pages']> = [];
  let text = '';
  let hasPrev = false;
  pageTexts.forEach((content, index) => {
    if (content.trim()) {
      if (hasPrev) text += '\n\n';
      const start = text.length;
      text += content;
      pages.push({ page: index + 1, start, end: text.length, hasText: true });
      hasPrev = true;
    } else {
      pages.push({ page: index + 1, start: text.length, end: text.length, hasText: false });
    }
  });
  return {
    filename: 'brief.pdf',
    format: 'pdf',
    method: 'pdfjs-text',
    text,
    trust: 'text-layer',
    humanReviewed: false,
    metadata: {
      byteLength: 512,
      characterCount: text.length,
      bomStripped: false,
      lineEndings: 'lf',
      pageCount: pages.length,
      pages,
    },
    warnings: [],
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Phase 3B PDF page provenance lifecycle and review rendering', () => {
  it('renders a visible conflict explanation with both exact competing quotes', () => {
    const { byId } = installMinimalDom();
    const analysis = analyze('website. 5 pages. 8 pages.');
    renderResults(analysis, () => {});
    const review = byId.get('panel-review')!;
    const conflicts = review.findAll(el => el.className.includes('conflict-card'));
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]!.findAll(el => el.tagName === 'H4')[0]?.textContent).toBe('Pages conflict');
    const quotes = conflicts[0]!.findAll(el => el.className.includes('source-quote')).map(el => el.textContent);
    expect(quotes).toEqual(['“5 pages”', '“8 pages”']);
  });
  it('1. renders PDF page labels on review diagnostics and preserves selection', () => {
    const { byId } = installMinimalDom();
    const extracted = makePdfExtraction(['Build a modern website quickly', '5 pages']);
    const provenance = provenanceFromExtraction(extracted, extracted.text)!;
    const analysis = analyze(extracted.text);
    const selected: Array<[number, number]> = [];

    renderReview(analysis, (s, e) => selected.push([s, e]), undefined, provenance);

    const reviewPanel = byId.get('panel-review')!;
    const pageLabels = reviewPanel.findAll(el => el.className.includes('pdf-page-label')).map(el => el.textContent);
    expect(pageLabels).toContain('PDF page 1');
    expect(pageLabels).toContain('PDF page 2');

    const deliverableRow = byId.get('finding-BR-101:15:22')!;
    expect(deliverableRow.findAll(el => el.className.includes('pdf-page-label'))[0]?.textContent).toBe('PDF page 1');
    const posBtn = deliverableRow.findAll(el => el.className.includes('position-button'))[0]!;
    posBtn.click();
    expect(selected).toEqual([[15, 22]]);
  });

  it('2 & 3. retains PDF provenance across re-analysis and human-read acknowledgement', () => {
    const { byId } = installMinimalDom();
    const extracted = makePdfExtraction(['website', 'quux']);
    const p0 = provenanceFromExtraction(extracted, extracted.text);
    const p1 = provenanceOnAnalyze(p0, extracted.text);
    expect(p1).toEqual(p0);

    const before = reviewRequest({ source: extracted.text });
    const residue = before.diagnostics.find(d => d.ruleId === 'BR-000')!;
    const afterAck = reviewRequest({ source: extracted.text, readByYouIds: [residue.id] });
    const p2 = provenanceOnAcknowledge(p1);
    expect(p2).toEqual(p0);

    renderResults(afterAck, () => {}, () => {}, false, p2);
    const residueRow = byId.get(`finding-${residue.id}`)!;
    expect(residueRow.findAll(el => el.className.includes('pdf-page-label'))[0]?.textContent).toBe('PDF page 2');
  });

  it('4 & 5. retains original PDF page labels after client reply while reply quotes get no page label', () => {
    const { byId } = installMinimalDom();
    const extracted = makePdfExtraction(['Build a modern website quickly', '5 pages']);
    const p0 = provenanceFromExtraction(extracted, extracted.text)!;

    const patched = applyPatch({
      source: extracted.text,
      reply: 'Need by 20 Dec',
      replyAuthor: 'client',
    });
    const pPatch = provenanceOnPatch(p0, extracted.text, patched.source)!;
    expect(pPatch).toEqual(p0);

    renderResults(patched.analysis, () => {}, undefined, false, pPatch);

    // Original PDF quotes retain exact PDF page numbers
    const websiteRow = byId.get('finding-BR-101:15:22')!;
    expect(websiteRow.findAll(el => el.className.includes('pdf-page-label'))[0]?.textContent).toBe('PDF page 1');
    const pagesRow = byId.get('finding-BR-303:32:39')!;
    expect(pagesRow.findAll(el => el.className.includes('pdf-page-label'))[0]?.textContent).toBe('PDF page 2');

    // Reply quote lies outside original PDF spans and must NOT inherit any PDF page label
    const deadlineDiag = patched.analysis.diagnostics.find(d => d.ruleId === 'BR-302' && d.quote)!;
    const deadlineRow = byId.get(`finding-${deadlineDiag.id}`)!;
    expect(deadlineRow.findAll(el => el.className.includes('pdf-page-label'))).toEqual([]);
  });

  it('invalidates PDF provenance on same-length replacement or modified/shortened original prefix while keeping non-PDF intact', () => {
    const extracted = makePdfExtraction(['Build a modern website quickly', '5 pages']);
    const p0 = provenanceFromExtraction(extracted, extracted.text)!;
    const original = extracted.text;

    // Valid append preserves PDF provenance
    expect(provenanceOnPatch(p0, original, `${original}\nNeed by 20 Dec`)).toEqual(p0);

    // Same-length replacement of original source invalidates PDF provenance
    const sameLengthReplaced = `${'X'.repeat(original.length)}\nNeed by 20 Dec`;
    expect(provenanceOnPatch(p0, original, sameLengthReplaced)).toBeUndefined();

    // Modified prefix invalidates PDF provenance
    const modifiedPrefix = `b${original.slice(1)}\nNeed by 20 Dec`;
    expect(provenanceOnPatch(p0, original, modifiedPrefix)).toBeUndefined();

    // Shortened source invalidates PDF provenance
    expect(provenanceOnPatch(p0, original, original.slice(0, original.length - 5))).toBeUndefined();

    // Non-PDF provenance and undefined continue to behave cleanly
    for (const format of ['txt', 'md', 'docx'] as const) {
      const nonPdf: ExtractionProvenance = { format };
      expect(provenanceOnPatch(nonPdf, original, `${original}\nreply`)).toEqual(nonPdf);
    }
    expect(provenanceOnPatch(undefined, original, `${original}\nreply`)).toBeUndefined();
  });

  it('assigns exact page labels for page 1 and page 2 and omits labels for cross-page or non-PDF quotes', () => {
    installMinimalDom();
    const source = 'my website\n\n5 pages ok';
    expect(source).toHaveLength(22);
    expect(source.slice(0, 10)).toBe('my website');
    expect(source.slice(10, 12)).toBe('\n\n');
    expect(source.slice(12, 22)).toBe('5 pages ok');

    const twoPageProvenance: ExtractionProvenance = ExtractionProvenanceSchema.parse({
      format: 'pdf',
      pdf: {
        pageCount: 2,
        pages: [
          { page: 1, start: 0, end: 10, hasText: true },
          { page: 2, start: 12, end: 22, hasText: true },
        ],
      },
    });
    const pages = twoPageProvenance.pdf!.pages;
    const analysis = analyze(source);

    const page1Diag = analysis.diagnostics.find(d => d.ruleId === 'BR-101')!;
    expect(page1Diag.quote).toEqual({ text: 'website', start: 3, end: 10 });
    const rowPage1 = diagnosticRow(page1Diag, source, () => {}, undefined, pages) as unknown as {
      findAll: (pred: (el: { className: string; textContent: string }) => boolean) => Array<{ textContent: string }>;
    };
    expect(rowPage1.findAll(el => el.className.includes('pdf-page-label')).map(el => el.textContent)).toEqual([
      'PDF page 1',
    ]);

    const page2Diag = analysis.diagnostics.find(d => d.ruleId === 'BR-303')!;
    expect(page2Diag.quote).toEqual({ text: '5 pages', start: 12, end: 19 });
    const rowPage2 = diagnosticRow(page2Diag, source, () => {}, undefined, pages) as unknown as {
      findAll: (pred: (el: { className: string; textContent: string }) => boolean) => Array<{ textContent: string }>;
    };
    expect(rowPage2.findAll(el => el.className.includes('pdf-page-label')).map(el => el.textContent)).toEqual([
      'PDF page 2',
    ]);

    const crossPageDiag: Diagnostic = DiagnosticSchema.parse({
      id: 'BR-000:3:19',
      ruleId: 'BR-000',
      status: 'warning',
      quote: { text: source.slice(3, 19), start: 3, end: 19 },
      trace: ['Cross-page quote span'],
      dependencies: [],
      readByYou: false,
    });
    const rowCross = diagnosticRow(crossPageDiag, source, () => {}, undefined, pages) as unknown as {
      findAll: (pred: (el: { className: string; textContent: string }) => boolean) => Array<{ textContent: string }>;
    };
    expect(rowCross.findAll(el => el.className.includes('pdf-page-label'))).toEqual([]);

    const rowNoProv = diagnosticRow(page1Diag, source, () => {}) as unknown as {
      findAll: (pred: (el: { className: string }) => boolean) => unknown[];
    };
    expect(rowNoProv.findAll(el => el.className.includes('pdf-page-label'))).toEqual([]);
  });

  it('6, 7 & 8. invalidates PDF provenance on manual edit, non-PDF load, and clear', () => {
    const pdf = makePdfExtraction(['website', '5 pages']);
    const pdfProv = provenanceFromExtraction(pdf, pdf.text);
    expect(pdfProv?.format).toBe('pdf');

    // Manual edit clears PDF provenance
    expect(provenanceOnManualEdit()).toBeUndefined();

    // Loading TXT, MD, or DOCX clears previous PDF metadata
    for (const format of ['txt', 'md', 'docx'] as const) {
      const nonPdf: ExtractionResult = {
        filename: `brief.${format}`,
        format,
        method: format === 'docx' ? 'mammoth-raw-text' : 'utf8-text',
        text: 'website',
        trust: 'text-layer',
        humanReviewed: false,
        metadata: { byteLength: 7, characterCount: 7, bomStripped: false, lineEndings: 'none' },
        warnings: [],
      };
      const next = provenanceFromExtraction(nonPdf, nonPdf.text);
      expect(next).toEqual({ format });
      expect(next?.pdf).toBeUndefined();
    }

    // Clear / example resets provenance
    expect(provenanceOnClear()).toBeUndefined();

    // If editor normalization modified line endings on a PDF, drop misaligned page map safely
    expect(provenanceFromExtraction(pdf, pdf.text + ' ')).toBeUndefined();
  });

  it('9. Download JSON button exports PDF provenance for the current session without reading textarea edits', async () => {
    const { byId } = installMinimalDom();
    const extracted = makePdfExtraction(['Build a modern website quickly', '5 pages']);
    const provenance = provenanceFromExtraction(extracted, extracted.text)!;
    const analysis = analyze(extracted.text);

    let capturedBlob: Blob | undefined;
    vi.stubGlobal('URL', {
      createObjectURL: (blob: Blob) => {
        capturedBlob = blob;
        return 'blob:briefready-test';
      },
      revokeObjectURL: () => {},
    });

    renderResults(analysis, () => {}, undefined, false, provenance);
    byId.get('brief-text')!.value = 'Manually edited draft should not enter JSON';
    byId.get('download-json')!.click();

    expect(capturedBlob).toBeDefined();
    const parsed = JSON.parse(await capturedBlob!.text());
    expect(parsed).toEqual(buildJsonExport(analysis, provenance));
    expect(parsed.schemaVersion).toBe('1.1.0');
    expect(parsed.sourceProvenance.format).toBe('pdf');
    expect(parsed.sourceProvenance.pageCount).toBe(2);
    expect(parsed.sourceProvenance.evidencePages.find((e: { quote: { text: string } }) => e.quote.text === '5 pages')?.pages).toEqual([2]);
  });
});
