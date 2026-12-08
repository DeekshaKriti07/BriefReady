export interface Span { text: string; start: number; end: number }
export interface Segment extends Span {
  delimiterEnd: number;
  delimiter: string;
  line: number;
  sentenceIndex: number;
  clauseIndex: number;
}
export interface Token extends Span { lower: string }

export function lineAt(source: string, offset: number): number {
  let line = 1;
  const limit = Math.min(offset, source.length);
  for (let i = 0; i < limit; i++) {
    if (source.charCodeAt(i) === 10) line++;
  }
  return line;
}

export function segment(source: string): Segment[] {
  const segments: Segment[] = [];
  let start = 0;
  let sentenceIndex = 0;
  let line = 1;
  for (let i = 0; i <= source.length; i++) {
    const ch = source[i] ?? '';
    if (i !== source.length && !'.!?;\r\n|'.includes(ch)) continue;
    // Do not split decimal numbers like 1.5k on '.'
    if (ch === '.' && /\d/.test(source[i - 1] ?? '') && /\d/.test(source[i + 1] ?? '')) continue;
    const raw = source.slice(start, i);
    const leading = raw.length - raw.trimStart().length;
    const text = raw.trim();
    let delimiterEnd = i;
    while (delimiterEnd < source.length && '.!?;\r\n|'.includes(source[delimiterEnd] ?? '')) delimiterEnd++;
    if (text) {
      const segStart = start + leading;
      for (let k = start; k < segStart; k++) if (source.charCodeAt(k) === 10) line++;
      segments.push({
        text,
        start: segStart,
        end: segStart + text.length,
        delimiterEnd,
        delimiter: source.slice(i, delimiterEnd),
        line,
        sentenceIndex: sentenceIndex++,
        clauseIndex: 0,
      });
      for (let k = segStart; k < delimiterEnd; k++) if (source.charCodeAt(k) === 10) line++;
    } else {
      for (let k = start; k < delimiterEnd; k++) if (source.charCodeAt(k) === 10) line++;
    }
    start = delimiterEnd;
    i = Math.max(i, delimiterEnd - 1);
  }
  return segments;
}

// Regexes belong to the tokenizer only. Packs cannot supply regular expressions.
export function tokenize(text: string, offset = 0): Token[] {
  return Array.from(
    text.matchAll(/\d{1,2}\/\d{1,2}\/\d{2,4}|\d{4}-\d{1,2}-\d{1,2}|\d{1,2}-\d{1,2}-\d{4}|\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+\.\d+[kKmM]?|[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*|\?\?|[+,:$£€₹]/gu),
    m => ({
      text: m[0],
      lower: m[0].toLowerCase().replaceAll('’', "'"),
      start: offset + m.index,
      end: offset + m.index + m[0].length,
    }),
  );
}

export function words(text: string): string[] { return tokenize(text).map(t => t.lower); }

export function sequenceAt(tokens: Token[], index: number, sequence: string[]): boolean {
  return sequence.length > 0 && sequence.every((word, j) => tokens[index + j]?.lower === word.toLowerCase());
}

export function hasSequence(tokens: Token[], text: string): boolean {
  return tokens.some((_, i) => sequenceAt(tokens, i, words(text)));
}
