export const MAX_INPUT = 50_000;
export function validateInput(source: string): void {
  if (source.length > MAX_INPUT) throw new Error('Keep the complete request within 50,000 characters.');
  if (!source.trim()) throw new Error('Paste a project request first.');
}
