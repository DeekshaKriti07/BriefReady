import { ExtractionProvenanceSchema } from '../contract/schemas';
import type { ExtractionProvenance, ExtractionResult } from '../contract/schemas';

/**
 * Derive explicit extraction provenance when loading a file into the editor.
 * Preserves PDF page metadata only when the canonical editor string matches extracted text verbatim;
 * clears previous PDF metadata for TXT, MD, and DOCX.
 */
export function provenanceFromExtraction(
  extracted: ExtractionResult,
  canonicalEditorText: string,
): ExtractionProvenance | undefined {
  if (extracted.format === 'pdf') {
    if (
      canonicalEditorText === extracted.text &&
      extracted.metadata.pageCount !== undefined &&
      extracted.metadata.pages
    ) {
      return ExtractionProvenanceSchema.parse({
        format: 'pdf',
        pdf: {
          pageCount: extracted.metadata.pageCount,
          pages: extracted.metadata.pages,
        },
      });
    }
    return undefined;
  }
  return ExtractionProvenanceSchema.parse({ format: extracted.format });
}

export function provenanceOnManualEdit(): undefined {
  return undefined;
}

export function provenanceOnClear(): undefined {
  return undefined;
}

export function provenanceOnAnalyze(
  current: ExtractionProvenance | undefined,
  source: string,
): ExtractionProvenance | undefined {
  if (!current) return undefined;
  if (current.format === 'pdf' && current.pdf) {
    const valid = current.pdf.pages.every(p => p.end <= source.length);
    return valid ? current : undefined;
  }
  return current;
}

export function provenanceOnAcknowledge(
  current: ExtractionProvenance | undefined,
): ExtractionProvenance | undefined {
  return current;
}

export function provenanceOnPatch(
  current: ExtractionProvenance | undefined,
  originalSource: string,
  patchedSource: string,
): ExtractionProvenance | undefined {
  if (!current) return undefined;
  if (current.format === 'pdf' && current.pdf) {
    const valid =
      patchedSource.startsWith(originalSource) &&
      current.pdf.pages.every(
        p => p.end <= originalSource.length && p.end <= patchedSource.length,
      );
    return valid ? current : undefined;
  }
  return current;
}
