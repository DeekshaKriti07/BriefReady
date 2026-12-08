export interface Span { text: string; start: number; end: number }
export interface Segment extends Span { delimiterEnd: number; delimiter: string }
export interface Token extends Span { lower: string }

export function segment(source: string): Segment[] {
  const segments: Segment[] = [];
  let start = 0;
  for (let i = 0; i <= source.length; i++) {
    if (i !== source.length && !'.!?;\r\n|'.includes(source[i] ?? '')) continue;
    if (source[i] === '.' && /[0-9]/.test(source[i - 1] ?? '') && /[0-9]/.test(source[i + 1] ?? '')) continue;
    const raw = source.slice(start, i);
    const leading = raw.length - raw.trimStart().length;
    const text = raw.trim();
    let delimiterEnd = i;
    while (delimiterEnd < source.length && '.!?;\r\n|'.includes(source[delimiterEnd] ?? '')) delimiterEnd++;
    if (text) segments.push({ text, start: start + leading, end: start + leading + text.length, delimiterEnd, delimiter: source.slice(i, delimiterEnd) });
    start = delimiterEnd;
    i = Math.max(i, delimiterEnd - 1);
  }
  return segments;
}

// Regexes belong to the tokenizer only. Packs cannot supply regular expressions.
export function tokenize(text: string, offset = 0): Token[] {
  return Array.from(text.matchAll(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*|\?\?|[+,:$£€₹]/gu), m => ({
    text: m[0], lower: m[0].toLowerCase().replaceAll('’', "'"), start: offset + m.index, end: offset + m.index + m[0].length,
  }));
}
export function words(text: string): string[] { return tokenize(text).map(t => t.lower); }
export function sequenceAt(tokens: Token[], index: number, sequence: string[]): boolean {
  return sequence.length > 0 && sequence.every((word, j) => tokens[index + j]?.lower === word.toLowerCase());
}
export function hasSequence(tokens: Token[], text: string): boolean {
  return tokens.some((_, i) => sequenceAt(tokens, i, words(text)));
}
