export interface ExtractionProgressEvent {
  stage: 'reading' | 'extracting' | 'complete' | 'error';
  pageIndex: number;
  totalPages: number;
  lineIndex: number;
  totalLines: number;
  revealedText: string;
  offsetStart: number;
  offsetEnd: number;
  timestamp: number;
  errorMessage?: string;
}

export type ExtractionProgressHandler = (event: ExtractionProgressEvent) => void;

export function emitLineProgressFromText(
  text: string,
  onProgress: ExtractionProgressHandler | undefined,
  pageIndex = 1,
  totalPages = 1,
): void {
  if (!onProgress) return;
  const lines = text.split('\n');
  const totalLines = Math.max(1, lines.length);
  let offset = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const end = offset + line.length + (i < lines.length - 1 ? 1 : 0);
    onProgress({
      stage: 'extracting',
      pageIndex,
      totalPages,
      lineIndex: i + 1,
      totalLines,
      revealedText: text.slice(0, end),
      offsetStart: offset,
      offsetEnd: end,
      timestamp: performance.now(),
    });
    offset = end;
  }
}
