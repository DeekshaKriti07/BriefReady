/**
 * Deterministic, conservative PDF page layout reconstruction.
 * Uses PDF.js text-item geometry locally without modifying text glyphs,
 * adding OCR, or mutating non-multi-column reading order.
 *
 * Reconstruction & preservation policy:
 * - Every non-whitespace text item (str.trim().length > 0) is preserved verbatim and
 *   appears exactly once in orderedItemIndices.
 * - Intra-column whitespace items and standalone empty-EOL paragraph breaks are preserved
 *   within their owning column in multi-column mode.
 * - Only confirmed cross-column plain-space gutter spacers may be excluded when separating
 *   multi-column prose vertically.
 * - Empty no-op items (str === '' && hasEOL === false) contribute nothing and may be omitted.
 */

export interface PdfTextItem {
  str: string;
  dir: string;
  width: number;
  height: number;
  transform: readonly number[];
  fontName: string;
  hasEOL: boolean;
}

export interface LetterSpacingFinding {
  pageNumber?: number;
  lineIndex: number;
  lineNumber: number;
  itemIndex: number;
  text: string;
  reason: string;
}

export interface ReconstructOptions {
  pageNumber?: number;
}

export type LayoutClassification =
  | 'single-column'
  | 'multi-column'
  | 'key-value-table'
  | 'ambiguous-fallback';

export interface ReconstructedPageResult {
  text: string;
  classification: LayoutClassification;
  usedFallback: boolean;
  fallbackReason?: string;
  orderedItemIndices: number[];
  excludedGutterItemIndices: number[];
  gutter?: { left: number; right: number };
  letterSpacingFindings: LetterSpacingFinding[];
  warnings: string[];
}

interface PositionedItem {
  index: number;
  item: PdfTextItem;
  tx: number;
  ty: number;
  width: number;
  fontSize: number;
  isSpaceOnly: boolean;
  isPlainSpaceSpacerCandidate: boolean;
  hasTabOrNbsp: boolean;
}

interface VisualLine {
  baselineY: number;
  avgFontSize: number;
  items: PositionedItem[];
  nonSpaceItems: PositionedItem[];
  startX: number;
  endX: number;
  wideGaps: Array<{
    afterNonSpaceIdx: number;
    leftEnd: number;
    rightStart: number;
    gapWidth: number;
    bridgedByTabOrNbsp: boolean;
  }>;
}

function getPlainColumnGaps(line: VisualLine) {
  return line.wideGaps.filter(g => !g.bridgedByTabOrNbsp);
}

interface BandAnalysis {
  classification: 'single-column' | 'multi-column' | 'key-value-table' | 'ambiguous-fallback';
  gutter?: { left: number; right: number };
  reason?: string;
  orderedLines: PositionedItem[][];
  excludedGutterItemIndices: number[];
}

const RTL_SCRIPT_PATTERN = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}]/u;

function containsRtlScript(str: string): boolean {
  return RTL_SCRIPT_PATTERN.test(str);
}

function isHorizontalStandardTransform(item: PdfTextItem): boolean {
  if (item.dir === 'ttb' || item.dir === 'rtl') return false;
  if (containsRtlScript(item.str)) return false;
  if (item.transform.length < 6) return false;
  const [a = 0, b = 0, c = 0, d = 0] = item.transform;
  if (Math.abs(b) > 0.01 || Math.abs(c) > 0.01) return false;
  if (a <= 0 || d <= 0) return false;
  return true;
}

function getPositionedItem(item: PdfTextItem, index: number): PositionedItem {
  const [a = 12, , , d = 12, tx = 0, ty = 0] = item.transform;
  const fontSize = item.height > 0 ? item.height : Math.max(Math.abs(a), Math.abs(d), 12);
  const hasTabOrNbsp = item.str.includes('\t') || item.str.includes('\u00A0');
  const isSpaceOnly = item.str.trim().length === 0;
  const isPlainSpaceSpacerCandidate =
    item.str.length > 0 && !hasTabOrNbsp && /^[ ]+$/.test(item.str);
  return {
    index,
    item,
    tx,
    ty,
    width: Math.abs(item.width),
    fontSize,
    isSpaceOnly,
    isPlainSpaceSpacerCandidate,
    hasTabOrNbsp,
  };
}

function streamOrderFallback(
  items: readonly PdfTextItem[],
  classification: 'single-column' | 'key-value-table' | 'ambiguous-fallback',
  reason?: string,
): Omit<ReconstructedPageResult, 'letterSpacingFindings' | 'warnings'> {
  let out = '';
  const orderedItemIndices: number[] = [];
  items.forEach((item, index) => {
    if (typeof item.str !== 'string') return;
    if (item.str.length > 0 || item.hasEOL) {
      orderedItemIndices.push(index);
    }
    out += item.str;
    if (item.hasEOL) out += '\n';
  });
  return {
    text: out.replace(/[\r\n]+$/, ''),
    classification,
    usedFallback: classification !== 'single-column',
    ...(reason ? { fallbackReason: reason } : {}),
    orderedItemIndices,
    excludedGutterItemIndices: [],
  };
}

function renderStreamOrderItems(items: readonly PositionedItem[]): string {
  let out = '';
  for (const p of items) {
    if (typeof p.item.str !== 'string') continue;
    out += p.item.str;
    if (p.item.hasEOL) out += '\n';
  }
  return out.replace(/[\r\n]+$/, '');
}

function groupIntoVisualLines(positioned: readonly PositionedItem[]): {
  lines: VisualLine[];
  baselineAmbiguityReason?: string;
} {
  const meaningful = positioned.filter(p => p.item.str.length > 0 || p.item.hasEOL);
  if (meaningful.length === 0) return { lines: [] };

  const nonSpace = meaningful.filter(p => !p.isSpaceOnly);
  const sortedNonSpace = [...nonSpace].sort((a, b) => b.ty - a.ty || a.tx - b.tx || a.index - b.index);

  const rawLines: Array<{ baselineY: number; avgFontSize: number; nonSpace: PositionedItem[]; items: PositionedItem[] }> = [];
  const assignedIndices = new Set<number>();
  let baselineAmbiguityReason: string | undefined;

  // 1. Form primary visual lines from non-whitespace text items
  for (const p of sortedNonSpace) {
    const current = rawLines.at(-1);
    if (current && Math.abs(p.ty - current.baselineY) <= 0.35 * Math.min(p.fontSize, current.avgFontSize)) {
      current.nonSpace.push(p);
      current.items.push(p);
      current.avgFontSize =
        current.nonSpace.reduce((sum, item) => sum + item.fontSize, 0) / current.nonSpace.length;
    } else {
      rawLines.push({ baselineY: p.ty, avgFontSize: p.fontSize, nonSpace: [p], items: [p] });
    }
    assignedIndices.add(p.index);
  }

  // 2. Attach space-only / empty-EOL items to matching baselines and record any multi-column ambiguity
  const remaining = meaningful.filter(p => !assignedIndices.has(p.index));
  const standaloneBlankPool: PositionedItem[] = [];
  for (const p of remaining) {
    let bestLine: (typeof rawLines)[number] | undefined;
    let bestDist = Infinity;
    for (const line of rawLines) {
      const dist = Math.abs(p.ty - line.baselineY);
      const tol = 0.35 * Math.min(p.fontSize, line.avgFontSize);
      if (dist <= tol && dist < bestDist) {
        bestDist = dist;
        bestLine = line;
      }
    }
    if (bestLine) {
      if (p.item.hasEOL) {
        if (bestDist > 0.5) {
          baselineAmbiguityReason ??=
            'Empty-EOL or blank line sits too close to an adjacent baseline; preserving PDF.js stream order.';
        } else {
          const sameSideThreshold = Math.max(24, 2.0 * bestLine.avgFontSize);
          const sameSideExistingEol = bestLine.items.some(existing => {
            if (!existing.item.hasEOL) return false;
            const existingEnd = existing.tx + existing.width;
            const minGap = Math.max(p.tx - existingEnd, existing.tx - (p.tx + p.width));
            return minGap < sameSideThreshold;
          });
          if (sameSideExistingEol) {
            baselineAmbiguityReason ??=
              'Same-baseline additional empty-EOL item would collapse paragraph break; preserving PDF.js stream order.';
          }
        }
      }
      bestLine.items.push(p);
      assignedIndices.add(p.index);
    } else {
      standaloneBlankPool.push(p);
    }
  }

  // 3. Group remaining standalone blank/whitespace-only items by baseline; flag stacked same-side blanks
  const sortedBlank = [...standaloneBlankPool].sort((a, b) => b.ty - a.ty || a.tx - b.tx || a.index - b.index);
  const blankLines: typeof rawLines = [];
  for (const p of sortedBlank) {
    const current = blankLines.at(-1);
    if (current && Math.abs(p.ty - current.baselineY) <= 0.35 * Math.min(p.fontSize, current.avgFontSize)) {
      const stackedSameColumnBlank = current.items.some(existing => {
        const minFont = Math.min(existing.fontSize, p.fontSize);
        const minGap = Math.max(p.tx - (existing.tx + existing.width), existing.tx - (p.tx + p.width));
        return minGap < Math.max(24, 2.0 * minFont);
      });
      if (stackedSameColumnBlank) {
        baselineAmbiguityReason ??=
          'Stacked whitespace-only or empty-EOL lines fall within baseline merge tolerance; preserving PDF.js stream order.';
      }
      current.items.push(p);
    } else {
      blankLines.push({ baselineY: p.ty, avgFontSize: p.fontSize, nonSpace: [], items: [p] });
    }
  }

  const allLines = [...rawLines, ...blankLines].sort((a, b) => b.baselineY - a.baselineY);

  return {
    ...(baselineAmbiguityReason ? { baselineAmbiguityReason } : {}),
    lines: allLines.map(line => {
      const lineNonSpace = [...line.nonSpace].sort((a, b) => a.tx - b.tx || a.index - b.index);
      const lineAll = [...line.items].sort((a, b) => a.tx - b.tx || a.index - b.index);

      const wideGaps: VisualLine['wideGaps'] = [];
      for (let i = 0; i < lineNonSpace.length - 1; i++) {
        const left = lineNonSpace[i]!;
        const right = lineNonSpace[i + 1]!;
        const leftEnd = left.tx + left.width;
        const gapWidth = right.tx - leftEnd;
        const threshold = Math.max(24, 2.0 * Math.max(left.fontSize, right.fontSize));
        if (gapWidth >= threshold) {
          const bridgedByTabOrNbsp = lineAll.some(
            s => s.isSpaceOnly && s.hasTabOrNbsp && s.tx + s.width > leftEnd + 0.5 && s.tx < right.tx - 0.5,
          );
          wideGaps.push({
            afterNonSpaceIdx: i,
            leftEnd,
            rightStart: right.tx,
            gapWidth,
            bridgedByTabOrNbsp,
          });
        }
      }

      const spanItems = lineNonSpace.length > 0 ? lineNonSpace : lineAll;
      const first = spanItems[0]!;
      const last = spanItems[spanItems.length - 1]!;
      return {
        baselineY: line.baselineY,
        avgFontSize: line.avgFontSize,
        items: lineAll,
        nonSpaceItems: lineNonSpace,
        startX: first.tx,
        endX: last.tx + last.width,
        wideGaps,
      };
    }),
  };
}

function hasOverlappingItemsOnAnyLine(lines: readonly VisualLine[]): boolean {
  for (const line of lines) {
    for (let i = 0; i < line.nonSpaceItems.length - 1; i++) {
      const a = line.nonSpaceItems[i]!;
      const b = line.nonSpaceItems[i + 1]!;
      const tol = 0.25 * Math.min(a.fontSize, b.fontSize);
      if (Math.abs(a.tx - b.tx) < 0.01 || a.tx + a.width > b.tx + tol) {
        return true;
      }
    }
  }
  return false;
}

const HORIZONTAL_WORD_GAP_FACTOR = 0.25;

function joinSegmentItems(items: readonly PositionedItem[]): string {
  let out = '';
  let lastNonEmpty: PositionedItem | undefined;
  let hadWhitespaceSinceLastNonEmpty = false;

  for (const curr of items) {
    if (curr.item.str.length === 0) {
      // Intervening empty-EOL item emits no characters and must not block genuine word gaps
      continue;
    }

    if (lastNonEmpty && !hadWhitespaceSinceLastNonEmpty && !lastNonEmpty.isSpaceOnly && !curr.isSpaceOnly) {
      const gap = curr.tx - (lastNonEmpty.tx + lastNonEmpty.width);
      const endsWithSpace = /[\s\u00A0]$/.test(lastNonEmpty.item.str);
      const startsWithSpace = /^[\s\u00A0]/.test(curr.item.str);
      // PDF.js emits explicit ' ' items for genuine word boundaries; use >= 0.25em (~space width)
      // so tightly tracked word fragments (e.g., 1.5pt at 12pt font) do not receive invented spaces.
      if (!endsWithSpace && !startsWithSpace && gap >= HORIZONTAL_WORD_GAP_FACTOR * Math.min(lastNonEmpty.fontSize, curr.fontSize)) {
        out += ' ';
      }
    }

    out += curr.item.str;
    if (curr.isSpaceOnly) {
      hadWhitespaceSinceLastNonEmpty = true;
    } else {
      lastNonEmpty = curr;
      hadWhitespaceSinceLastNonEmpty = /[\s\u00A0]$/.test(curr.item.str);
    }
  }

  return out.replace(/[\r\n]+$/, '');
}

function isShortLabelSegment(items: readonly PositionedItem[]): {
  text: string;
  words: number;
  isColonLabel: boolean;
  isShortLabel: boolean;
} {
  const nonSpace = items.filter(p => !p.isSpaceOnly);
  const text = joinSegmentItems(nonSpace).trim();
  const words = text.split(/\s+/).filter(Boolean).length;
  const endsWithColon = text.endsWith(':');
  const stem = endsWithColon ? text.slice(0, -1).trim() : text;
  const hasInternalSentencePunct = /[.!?]/.test(stem);
  const isShortLabel = words >= 1 && words <= 3 && text.length <= 28 && !/[.!?]$/.test(text);
  const isColonLabel = endsWithColon && words >= 1 && words <= 3 && text.length <= 28 && !hasInternalSentencePunct;
  return { text, words, isColonLabel, isShortLabel };
}

function isShortValueSegment(items: readonly PositionedItem[]): boolean {
  const nonSpace = items.filter(p => !p.isSpaceOnly);
  const text = joinSegmentItems(nonSpace).trim();
  const words = text.split(/\s+/).filter(Boolean).length;
  return words >= 1 && words <= 5 && !/[.!?]$/.test(text);
}

type ColumnClassificationDecision =
  | { kind: 'multi-column' }
  | { kind: 'key-value-table'; reason: string }
  | { kind: 'ambiguous-fallback'; reason: string };

/**
 * Defect 1 fix: distinguish key-value tables (including colon-less wrapped tables)
 * from genuine two-column prose using multiple structural cues:
 * - Colon-labelled rows
 * - Short label + short value 1-to-1 rows
 * - Sparse left-column labels aligned with interleaved right-only continuation lines
 *   (e.g., Left+Right -> Right-only -> Left+Right, which never occurs in continuous prose)
 * - Trailing continuation lines paired with exclusively short left labels and short values
 */
function classifyTwoColumnBand(
  occupancy: ReadonlyArray<'both' | 'left-only' | 'right-only'>,
  pairs: ReadonlyArray<{ left: PositionedItem[]; right: PositionedItem[] }>,
  leftOnlyLines: ReadonlyArray<PositionedItem[]>,
  rightOnlyLines: ReadonlyArray<PositionedItem[]>,
): ColumnClassificationDecision {
  const leftMeta = pairs.map(p => isShortLabelSegment(p.left));
  const colonLabels = leftMeta.filter(m => m.isColonLabel).length;
  const shortLabels = leftMeta.filter(m => m.isShortLabel).length;
  const shortLabelValueRows = pairs.filter(
    (p, idx) => (leftMeta[idx]!.isColonLabel || leftMeta[idx]!.isShortLabel) && isShortValueSegment(p.right),
  ).length;

  // Detect interleaved right-only continuation lines followed by another row with a left entry
  let hasInterleavedRightOnly = false;
  let seenRightOnly = false;
  for (const kind of occupancy) {
    if (kind === 'right-only') {
      seenRightOnly = true;
    } else if (seenRightOnly && (kind === 'both' || kind === 'left-only')) {
      hasInterleavedRightOnly = true;
      break;
    }
  }

  // Detect trailing-only right continuation lines (possible in both wrapped tables and uneven prose)
  const rightCount = pairs.length + rightOnlyLines.length;
  const leftCount = pairs.length + leftOnlyLines.length;
  const leftOnlyAllShortLabels =
    leftOnlyLines.length === 0 ||
    leftOnlyLines.every(l => {
      const m = isShortLabelSegment(l);
      return m.isColonLabel || m.isShortLabel;
    });

  // 1. Short colon-labelled table structure:
  // Either every paired row uses a short colon label (with optional short left continuations),
  // or repeated (>= 2) short colon labels form a majority AND all remaining rows are short labels.
  if (colonLabels > 0) {
    const allShortTableRows = shortLabels === pairs.length && leftOnlyAllShortLabels;
    const repeatedMajorityColonTable =
      colonLabels === pairs.length || (colonLabels >= 2 && colonLabels >= Math.ceil(pairs.length / 2) && allShortTableRows);
    if (repeatedMajorityColonTable && leftOnlyAllShortLabels) {
      return {
        kind: 'key-value-table',
        reason: 'Two-column key-value table detected (colon labels); preserving row-wise reading order.',
      };
    }
    return {
      kind: 'ambiguous-fallback',
      reason: 'Mixed key-value labels and prose lines in the same band; preserving stream order.',
    };
  }

  // 2. Interleaved right-only continuations (Left+Right -> Right-only -> Left+Right):
  // Never happens in normal two-column prose. If all left labels are short labels, it's a wrapped table;
  // otherwise it is ambiguous/irregular.
  if (hasInterleavedRightOnly) {
    if (shortLabels === pairs.length && leftOnlyAllShortLabels) {
      return {
        kind: 'key-value-table',
        reason: 'Wrapped two-column key-value table detected (sparse left labels with wrapped right values); preserving row-wise reading order.',
      };
    }
    return {
      kind: 'ambiguous-fallback',
      reason: 'Interleaved right-only lines with non-label left column; preserving stream order.',
    };
  }

  // 3. All paired rows are short labels + short values with no left/right continuation sentences
  if (shortLabelValueRows === pairs.length && leftOnlyLines.length === 0 && rightOnlyLines.length === 0) {
    return {
      kind: 'key-value-table',
      reason: 'Two-column key-value table detected; preserving row-wise reading order.',
    };
  }

  // 4. All left entries are short 1-3 word labels (no sentence punctuation), right has wrapped
  // continuation lines (rightCount > leftCount), and at least one paired row has a short value (e.g., "Budget | 5000 usd")
  if (
    shortLabels === pairs.length &&
    leftOnlyLines.length === 0 &&
    rightCount > leftCount &&
    pairs.some(p => isShortValueSegment(p.right))
  ) {
    return {
      kind: 'key-value-table',
      reason: 'Wrapped two-column key-value table detected (short left labels with wrapped right cell); preserving row-wise reading order.',
    };
  }

  return { kind: 'multi-column' };
}

function splitRowItemsByGutter(
  line: VisualLine,
  gutterLeft: number,
  gutterRight: number,
): {
  left: PositionedItem[];
  right: PositionedItem[];
  excludedGutterIndices: number[];
  ambiguousReason?: string;
} {
  const columnGap = getPlainColumnGaps(line)[0]!;
  const splitAt = columnGap.afterNonSpaceIdx + 1;
  const leftNonSpace = line.nonSpaceItems.slice(0, splitAt);
  const rightNonSpace = line.nonSpaceItems.slice(splitAt);
  const leftEnd = columnGap.leftEnd;
  const rightStart = columnGap.rightStart;
  const threshold = Math.max(24, 2.0 * line.avgFontSize);

  const leftSet = new Set(leftNonSpace.map(p => p.index));
  const rightSet = new Set(rightNonSpace.map(p => p.index));

  const left: PositionedItem[] = [];
  const right: PositionedItem[] = [];
  const excludedGutterIndices: number[] = [];

  // Explicit tabs or NBSP inside the candidate column gap are real formatting whitespace, never synthetic fillers
  const explicitWhitespaceInGap = line.items.find(
    p => p.isSpaceOnly && p.hasTabOrNbsp && p.tx + p.width > leftEnd + 0.5 && p.tx < rightStart - 0.5,
  );
  if (explicitWhitespaceInGap) {
    return {
      left: [],
      right: [],
      excludedGutterIndices: [],
      ambiguousReason:
        'Explicit tab or non-breaking space spans the column gap; preserving PDF.js stream order.',
    };
  }

  // Only plain ASCII space items strictly aligned across [leftEnd, rightStart] with geometric confirmation can be excluded
  const gapSpaceItems = line.items.filter(
    p => p.isPlainSpaceSpacerCandidate && p.tx >= leftEnd - 0.5 && p.tx + p.width <= rightStart + 0.5,
  );
  const wideGapSpacers = gapSpaceItems.filter(p => p.width >= threshold);
  const gutterSpacerSet = new Set<number>();
  if (wideGapSpacers.length > 0) {
    for (const s of wideGapSpacers) gutterSpacerSet.add(s.index);
  } else if (gapSpaceItems.length === 1 && rightStart - leftEnd >= threshold && gapSpaceItems[0]!.item.str === ' ') {
    const only = gapSpaceItems[0]!;
    if (only.width >= 0.5 * (rightStart - leftEnd)) {
      gutterSpacerSet.add(only.index);
    }
  }

  for (const p of line.items) {
    if (gutterSpacerSet.has(p.index)) {
      excludedGutterIndices.push(p.index);
      continue;
    }
    if (leftSet.has(p.index)) {
      left.push(p);
    } else if (rightSet.has(p.index)) {
      right.push(p);
    } else if (p.tx > gutterLeft + 0.5 && p.tx + p.width < gutterRight - 0.5 && p.tx > leftEnd + 0.5 && p.tx + p.width < rightStart - 0.5) {
      // Unconfirmed floating whitespace strictly inside the vertical gutter
      return {
        left: [],
        right: [],
        excludedGutterIndices: [],
        ambiguousReason:
          'Floating whitespace item positioned inside column gutter without geometric confirmation; preserving PDF.js stream order.',
      };
    } else if (p.tx + p.width <= leftEnd + 0.5 || p.tx <= leftEnd + 0.5) {
      // Intra-column left whitespace, whitespace immediately adjacent to leftEnd, or left empty-EOL
      left.push(p);
    } else {
      // Intra-column right whitespace, whitespace immediately adjacent to rightStart, or right empty-EOL
      right.push(p);
    }
  }

  return { left, right, excludedGutterIndices };
}

function splitSingleColumnLineWithBlankSide(
  line: VisualLine,
  side: 'left' | 'right',
  gutterLeft: number,
  gutterRight: number,
): {
  primaryItems: PositionedItem[];
  oppositeBlankItems: PositionedItem[];
  excludedGutterIndices: number[];
  ambiguousReason?: string;
} {
  const threshold = Math.max(24, 2.0 * line.avgFontSize);
  const nonSpaceSet = new Set(line.nonSpaceItems.map(p => p.index));
  const primaryItems: PositionedItem[] = [];
  const oppositeBlankItems: PositionedItem[] = [];
  const excludedGutterIndices: number[] = [];

  for (const p of line.items) {
    if (nonSpaceSet.has(p.index)) {
      primaryItems.push(p);
      continue;
    }

    if (side === 'left') {
      if (p.hasTabOrNbsp && p.tx + p.width > gutterLeft + 0.5 && p.tx < gutterRight - 0.5) {
        return {
          primaryItems: [],
          oppositeBlankItems: [],
          excludedGutterIndices: [],
          ambiguousReason:
            'Explicit tab or non-breaking space enters column gutter; preserving PDF.js stream order.',
        };
      }
      const isGutterSpacer =
        p.isPlainSpaceSpacerCandidate &&
        p.width >= threshold &&
        p.tx >= line.endX - 0.5 &&
        p.tx <= gutterLeft + 0.5 &&
        p.tx + p.width >= gutterRight - 0.5 &&
        p.tx + p.width <= gutterRight + 0.5;
      if (isGutterSpacer) {
        excludedGutterIndices.push(p.index);
      } else if (p.tx >= gutterRight - 0.5) {
        oppositeBlankItems.push(p);
      } else if (p.tx > gutterLeft + 0.5 && p.tx < gutterRight - 0.5) {
        return {
          primaryItems: [],
          oppositeBlankItems: [],
          excludedGutterIndices: [],
          ambiguousReason:
            'Ambiguous blank or whitespace item inside column gutter; preserving PDF.js stream order.',
        };
      } else {
        primaryItems.push(p);
      }
    } else {
      if (p.hasTabOrNbsp && p.tx + p.width > gutterLeft + 0.5 && p.tx < gutterRight - 0.5) {
        return {
          primaryItems: [],
          oppositeBlankItems: [],
          excludedGutterIndices: [],
          ambiguousReason:
            'Explicit tab or non-breaking space enters column gutter; preserving PDF.js stream order.',
        };
      }
      const isGutterSpacer =
        p.isPlainSpaceSpacerCandidate &&
        p.width >= threshold &&
        p.tx >= gutterLeft - 0.5 &&
        p.tx <= gutterLeft + 0.5 &&
        p.tx + p.width >= gutterRight - 0.5 &&
        p.tx + p.width <= line.startX + 0.5;
      if (isGutterSpacer) {
        excludedGutterIndices.push(p.index);
      } else if (p.tx + p.width <= gutterLeft + 0.5) {
        oppositeBlankItems.push(p);
      } else if (p.tx > gutterLeft + 0.5 && p.tx < gutterRight - 0.5) {
        return {
          primaryItems: [],
          oppositeBlankItems: [],
          excludedGutterIndices: [],
          ambiguousReason:
            'Ambiguous blank or whitespace item inside column gutter; preserving PDF.js stream order.',
        };
      } else {
        primaryItems.push(p);
      }
    }
  }

  return { primaryItems, oppositeBlankItems, excludedGutterIndices };
}

function analyzeColumnBand(bandLines: readonly VisualLine[]): BandAnalysis {
  const nonBlankLines = bandLines.filter(l => l.nonSpaceItems.length > 0);
  const splitLines = nonBlankLines.filter(l => getPlainColumnGaps(l).length === 1);
  const multiGapLines = nonBlankLines.filter(l => getPlainColumnGaps(l).length >= 2);

  if (multiGapLines.length > 0) {
    return {
      classification: 'ambiguous-fallback',
      reason: 'Irregular or multi-cell table detected (multiple column gaps on a single line).',
      orderedLines: bandLines.map(l => l.items),
      excludedGutterItemIndices: [],
    };
  }
  if (splitLines.length < 1) {
    return {
      classification: 'ambiguous-fallback',
      reason: 'Insufficient consecutive two-column lines to confirm column layout.',
      orderedLines: bandLines.map(l => l.items),
      excludedGutterItemIndices: [],
    };
  }

  const gutterLeft = Math.max(...splitLines.map(l => getPlainColumnGaps(l)[0]!.leftEnd));
  const gutterRight = Math.min(...splitLines.map(l => getPlainColumnGaps(l)[0]!.rightStart));
  const avgFont = splitLines.reduce((sum, l) => sum + l.avgFontSize, 0) / splitLines.length;
  if (gutterRight - gutterLeft < Math.max(16, 1.5 * avgFont)) {
    return {
      classification: 'ambiguous-fallback',
      reason: 'Candidate vertical gutters do not align consistently across lines.',
      orderedLines: bandLines.map(l => l.items),
      excludedGutterItemIndices: [],
    };
  }

  // Ensure every single-segment non-blank line sits cleanly in one column without crossing the gutter
  for (const line of nonBlankLines) {
    if (getPlainColumnGaps(line).length === 0) {
      const crosses = line.startX < gutterRight && line.endX > gutterLeft;
      if (crosses) {
        return {
          classification: 'ambiguous-fallback',
          reason: 'Line inside candidate column band crosses the vertical gutter.',
          orderedLines: bandLines.map(l => l.items),
          excludedGutterItemIndices: [],
        };
      }
    }
  }

  const occupancy: Array<'both' | 'left-only' | 'right-only'> = [];
  const pairs: Array<{ left: PositionedItem[]; right: PositionedItem[] }> = [];
  const leftOnlyLines: PositionedItem[][] = [];
  const rightOnlyLines: PositionedItem[][] = [];
  const leftLines: PositionedItem[][] = [];
  const rightLines: PositionedItem[][] = [];
  const excludedGutterItemIndices: number[] = [];

  for (const line of bandLines) {
    if (line.nonSpaceItems.length === 0) {
      // Phase 4G Defect 1 fix: standalone blank/whitespace-only line inside the band.
      // Any item entering or sitting inside (gutterLeft, gutterRight) triggers conservative fallback
      // so no meaningful item can ever be silently dropped.
      const leftBlanks = line.items.filter(p => p.tx <= gutterLeft && p.tx + p.width <= gutterLeft + 0.5);
      const rightBlanks = line.items.filter(p => p.tx >= gutterRight - 0.5);
      const accounted = new Set<number>([...leftBlanks.map(p => p.index), ...rightBlanks.map(p => p.index)]);
      const uncertainBlanks = line.items.filter(p => !accounted.has(p.index));
      if (uncertainBlanks.length > 0) {
        return {
          classification: 'ambiguous-fallback',
          reason: 'Standalone blank line contains in-gutter or unowned whitespace; preserving stream order.',
          orderedLines: bandLines.map(l => l.items),
          excludedGutterItemIndices: [],
        };
      }
      if (leftBlanks.length > 0) leftLines.push(leftBlanks);
      if (rightBlanks.length > 0) rightLines.push(rightBlanks);
      continue;
    }

    if (getPlainColumnGaps(line).length === 1) {
      const split = splitRowItemsByGutter(line, gutterLeft, gutterRight);
      if (split.ambiguousReason) {
        return {
          classification: 'ambiguous-fallback',
          gutter: { left: gutterLeft, right: gutterRight },
          reason: split.ambiguousReason,
          orderedLines: bandLines.map(l => l.items),
          excludedGutterItemIndices: [],
        };
      }
      occupancy.push('both');
      pairs.push({ left: split.left, right: split.right });
      leftLines.push(split.left);
      rightLines.push(split.right);
      excludedGutterItemIndices.push(...split.excludedGutterIndices);
    } else if (line.endX <= gutterLeft) {
      const split = splitSingleColumnLineWithBlankSide(line, 'left', gutterLeft, gutterRight);
      if (split.ambiguousReason) {
        return {
          classification: 'ambiguous-fallback',
          gutter: { left: gutterLeft, right: gutterRight },
          reason: split.ambiguousReason,
          orderedLines: bandLines.map(l => l.items),
          excludedGutterItemIndices: [],
        };
      }
      occupancy.push('left-only');
      leftOnlyLines.push(split.primaryItems);
      leftLines.push(split.primaryItems);
      if (split.oppositeBlankItems.length > 0) {
        rightLines.push(split.oppositeBlankItems);
      }
      excludedGutterItemIndices.push(...split.excludedGutterIndices);
    } else {
      const split = splitSingleColumnLineWithBlankSide(line, 'right', gutterLeft, gutterRight);
      if (split.ambiguousReason) {
        return {
          classification: 'ambiguous-fallback',
          gutter: { left: gutterLeft, right: gutterRight },
          reason: split.ambiguousReason,
          orderedLines: bandLines.map(l => l.items),
          excludedGutterItemIndices: [],
        };
      }
      occupancy.push('right-only');
      rightOnlyLines.push(split.primaryItems);
      rightLines.push(split.primaryItems);
      if (split.oppositeBlankItems.length > 0) {
        leftLines.push(split.oppositeBlankItems);
      }
      excludedGutterItemIndices.push(...split.excludedGutterIndices);
    }
  }

  if (pairs.length + leftOnlyLines.length < 2 || pairs.length + rightOnlyLines.length < 2) {
    return {
      classification: 'ambiguous-fallback',
      gutter: { left: gutterLeft, right: gutterRight },
      reason: 'Insufficient two-column lines in each column to confirm layout.',
      orderedLines: bandLines.map(l => l.items),
      excludedGutterItemIndices: [],
    };
  }

  const decision = classifyTwoColumnBand(occupancy, pairs, leftOnlyLines, rightOnlyLines);
  if (decision.kind === 'ambiguous-fallback') {
    return {
      classification: 'ambiguous-fallback',
      gutter: { left: gutterLeft, right: gutterRight },
      reason: decision.reason,
      orderedLines: bandLines.map(l => l.items),
      excludedGutterItemIndices: [],
    };
  }
  if (decision.kind === 'key-value-table') {
    const streamItems = bandLines.flatMap(l => l.items).sort((a, b) => a.index - b.index);
    return {
      classification: 'key-value-table',
      gutter: { left: gutterLeft, right: gutterRight },
      reason: decision.reason,
      orderedLines: [streamItems],
      excludedGutterItemIndices: [],
    };
  }

  return {
    classification: 'multi-column',
    gutter: { left: gutterLeft, right: gutterRight },
    orderedLines: [...leftLines, ...rightLines],
    excludedGutterItemIndices,
  };
}

/**
 * Conservatively detect decorative letter spacing without altering any characters.
 * Explicitly excludes "I am", "A B", single-letter list markers, digits, and normal prose.
 */
export function detectDecorativeLetterSpacing(
  lines: readonly VisualLine[],
  options?: ReconstructOptions,
): LetterSpacingFinding[] {
  const findings: LetterSpacingFinding[] = [];
  const pageProp = options?.pageNumber !== undefined ? { pageNumber: options.pageNumber } : {};
  lines.forEach((line, lineIndex) => {
    line.nonSpaceItems.forEach(p => {
      const trimmed = p.item.str.trim();
      const tokens = trimmed.split(/\s+/).filter(Boolean);
      if (tokens.length < 4) return;

      let run: string[] = [];
      const flushRun = () => {
        if (run.length >= 4) {
          findings.push({
            ...pageProp,
            lineIndex,
            lineNumber: lineIndex + 1,
            itemIndex: p.index,
            text: run.join(' '),
            reason: `Detected ${run.length} consecutive space-separated single letters; possible decorative letter spacing (text left unmodified).`,
          });
        }
        run = [];
      };

      for (const token of tokens) {
        if (/^\p{L}$/u.test(token)) {
          run.push(token);
        } else {
          flushRun();
        }
      }
      flushRun();
    });

    if (line.nonSpaceItems.length >= 2) {
      const combinedTokens = line.nonSpaceItems.flatMap(p =>
        p.item.str.trim().split(/\s+/).filter(Boolean).map(tok => ({ tok, itemIndex: p.index })),
      );
      const itemRuns = line.nonSpaceItems.map(p => p.item.str.trim().split(/\s+/).filter(Boolean));
      const threeLetterSpacedGroups = itemRuns.filter(
        tokens => tokens.length >= 3 && tokens.every(tok => /^\p{L}$/u.test(tok)),
      );
      if (threeLetterSpacedGroups.length >= 2 && !findings.some(f => f.lineIndex === lineIndex)) {
        findings.push({
          ...pageProp,
          lineIndex,
          lineNumber: lineIndex + 1,
          itemIndex: combinedTokens[0]?.itemIndex ?? 0,
          text: line.nonSpaceItems.map(p => p.item.str.trim()).join(' '),
          reason:
            'Detected adjacent groups of space-separated single letters across items; possible decorative letter spacing (text left unmodified).',
        });
      }
    }
  });
  return findings;
}

function lineCrossesGap(line: VisualLine, gap: { leftEnd: number; rightStart: number }): boolean {
  return line.startX < gap.rightStart && line.endX > gap.leftEnd;
}

export function reconstructPdfPageLayout(
  items: readonly PdfTextItem[],
  options?: ReconstructOptions,
): ReconstructedPageResult {
  const warnings: string[] = [];

  if (items.length === 0) {
    return {
      text: '',
      classification: 'single-column',
      usedFallback: false,
      orderedItemIndices: [],
      excludedGutterItemIndices: [],
      letterSpacingFindings: [],
      warnings,
    };
  }

  for (const item of items) {
    if (typeof item.str !== 'string') continue;
    if (item.str.trim().length === 0 && !item.hasEOL) continue;
    if (!isHorizontalStandardTransform(item)) {
      const reason =
        item.dir === 'ttb'
          ? 'Vertical text detected; preserving PDF.js stream order.'
          : item.dir === 'rtl' || containsRtlScript(item.str)
            ? 'Right-to-left (RTL) text detected; preserving PDF.js stream order.'
            : 'Rotated or non-standard text transform detected; preserving PDF.js stream order.';
      const horizontalPositioned = items
        .map((it, index) => getPositionedItem(it, index))
        .filter(p => isHorizontalStandardTransform(p.item));
      const horizontalLines = groupIntoVisualLines(horizontalPositioned).lines;
      const fallbackFindings = detectDecorativeLetterSpacing(horizontalLines, options);
      warnings.push(reason);
      for (const finding of fallbackFindings) {
        warnings.push(`Line ${finding.lineNumber}: ${finding.reason}`);
      }
      return {
        ...streamOrderFallback(items, 'ambiguous-fallback', reason),
        letterSpacingFindings: fallbackFindings,
        warnings,
      };
    }
  }

  const positioned = items.map((item, index) => getPositionedItem(item, index));
  const grouped = groupIntoVisualLines(positioned);
  const lines = grouped.lines;
  const letterSpacingFindings = detectDecorativeLetterSpacing(lines, options);
  for (const finding of letterSpacingFindings) {
    warnings.push(`Line ${finding.lineNumber}: ${finding.reason}`);
  }

  const nonBlankLines = lines.filter(l => l.nonSpaceItems.length > 0);
  if (nonBlankLines.length === 0) {
    return {
      ...streamOrderFallback(items, 'single-column'),
      letterSpacingFindings,
      warnings,
    };
  }

  if (hasOverlappingItemsOnAnyLine(nonBlankLines)) {
    const reason = 'Overlapping text items detected on a visual line; preserving PDF.js stream order.';
    warnings.push(reason);
    return {
      ...streamOrderFallback(items, 'ambiguous-fallback', reason),
      letterSpacingFindings,
      warnings,
    };
  }

  const anyWideGap = nonBlankLines.some(l => l.wideGaps.length > 0);
  if (!anyWideGap) {
    // Ordinary single-column pages require no column/baseline reconstruction; preserve stream order & findings
    return {
      ...streamOrderFallback(items, 'single-column'),
      letterSpacingFindings,
      warnings,
    };
  }

  if (grouped.baselineAmbiguityReason) {
    warnings.push(grouped.baselineAmbiguityReason);
    return {
      ...streamOrderFallback(items, 'ambiguous-fallback', grouped.baselineAmbiguityReason),
      letterSpacingFindings,
      warnings,
    };
  }

  const hasSingleGapLine = nonBlankLines.some(l => getPlainColumnGaps(l).length === 1);
  if (!hasSingleGapLine) {
    const reason = 'Insufficient column-gap lines; preserving PDF.js stream order.';
    warnings.push(reason);
    return {
      ...streamOrderFallback(items, 'ambiguous-fallback', reason),
      letterSpacingFindings,
      warnings,
    };
  }

  // Phase 4G Defect 2 fix: partition lines into full-width boundaries and column bands locally
  // using nearest preceding/following single-gap bounds rather than one global page-wide intersection.
  const prevGapForLine: Array<{ leftEnd: number; rightStart: number } | undefined> = new Array(lines.length);
  const nextGapForLine: Array<{ leftEnd: number; rightStart: number } | undefined> = new Array(lines.length);
  let lastGap: { leftEnd: number; rightStart: number } | undefined;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    const gaps = getPlainColumnGaps(l);
    if (l.nonSpaceItems.length > 0 && gaps.length === 1) {
      lastGap = gaps[0]!;
    } else {
      prevGapForLine[i] = lastGap;
    }
  }
  let upcomingGap: { leftEnd: number; rightStart: number } | undefined;
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i]!;
    const gaps = getPlainColumnGaps(l);
    if (l.nonSpaceItems.length > 0 && gaps.length === 1) {
      upcomingGap = gaps[0]!;
    } else {
      nextGapForLine[i] = upcomingGap;
    }
  }

  const regions: Array<{ kind: 'full-width'; line: VisualLine } | { kind: 'band'; lines: VisualLine[] }> = [];
  let currentBand: VisualLine[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const prevGap = prevGapForLine[i];
    const nextGap = nextGapForLine[i];
    const isSpanningLine =
      line.nonSpaceItems.length > 0 &&
      getPlainColumnGaps(line).length === 0 &&
      (prevGap && nextGap
        ? lineCrossesGap(line, prevGap) && lineCrossesGap(line, nextGap)
        : prevGap
          ? lineCrossesGap(line, prevGap)
          : nextGap
            ? lineCrossesGap(line, nextGap)
            : false);

    if (isSpanningLine) {
      if (currentBand.length > 0) {
        regions.push({ kind: 'band', lines: currentBand });
        currentBand = [];
      }
      regions.push({ kind: 'full-width', line });
    } else {
      currentBand.push(line);
    }
  }
  if (currentBand.length > 0) {
    regions.push({ kind: 'band', lines: currentBand });
  }

  const bandAnalyses = regions
    .filter((r): r is { kind: 'band'; lines: VisualLine[] } => r.kind === 'band')
    .map(r => analyzeColumnBand(r.lines));

  const fallbackBand = bandAnalyses.find(b => b.classification === 'ambiguous-fallback');
  if (fallbackBand) {
    warnings.push(fallbackBand.reason ?? 'Ambiguous multi-column layout; preserving PDF.js stream order.');
    return {
      ...streamOrderFallback(items, 'ambiguous-fallback', fallbackBand.reason),
      letterSpacingFindings,
      warnings,
    };
  }

  const hasMultiColumnBand = bandAnalyses.some(b => b.classification === 'multi-column');
  const keyValueBands = bandAnalyses.filter(b => b.classification === 'key-value-table');

  if (!hasMultiColumnBand && keyValueBands.length > 0) {
    const reason = keyValueBands[0]!.reason ?? 'Key-value table detected; preserving row-wise stream order.';
    warnings.push(reason);
    return {
      ...streamOrderFallback(items, 'key-value-table', reason),
      gutter: keyValueBands[0]!.gutter,
      letterSpacingFindings,
      warnings,
    };
  }

  // Reconstruct ordered segments from full-width lines, stream-order table bands, and column-ordered prose bands
  for (const kv of keyValueBands) {
    if (kv.reason) warnings.push(kv.reason);
  }

  const textSegments: string[] = [];
  const orderedItemIndices: number[] = [];
  const excludedGutterItemIndices: number[] = [];
  let primaryGutter: { left: number; right: number } | undefined;
  let bandIdx = 0;

  for (const region of regions) {
    if (region.kind === 'full-width') {
      textSegments.push(joinSegmentItems(region.line.items));
      for (const p of region.line.items) {
        orderedItemIndices.push(p.index);
      }
    } else {
      const analyzed = bandAnalyses[bandIdx++]!;
      primaryGutter ??= analyzed.gutter;
      if (analyzed.classification === 'key-value-table') {
        const tableItems = analyzed.orderedLines[0] ?? [];
        textSegments.push(renderStreamOrderItems(tableItems));
        for (const p of tableItems) {
          orderedItemIndices.push(p.index);
        }
      } else {
        for (const line of analyzed.orderedLines) {
          textSegments.push(joinSegmentItems(line));
          for (const p of line) {
            orderedItemIndices.push(p.index);
          }
        }
      }
      excludedGutterItemIndices.push(...analyzed.excludedGutterItemIndices);
    }
  }

  const reconstructedText = textSegments.join('\n').replace(/[\r\n]+$/, '');

  return {
    text: reconstructedText,
    classification: 'multi-column',
    usedFallback: false,
    orderedItemIndices,
    excludedGutterItemIndices,
    ...(primaryGutter ? { gutter: primaryGutter } : {}),
    letterSpacingFindings,
    warnings,
  };
}
