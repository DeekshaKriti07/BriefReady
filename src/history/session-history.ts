import type { Analysis, PatchOutput } from '../contract/schemas';

export interface SessionRevision {
  version: number;
  kind: 'analysis' | 'reply' | 'decision';
  analysis: Analysis;
  patch?: PatchOutput;
  decisionRecordId?: string;
}

export interface AdjacentTransition {
  index: number;
  before: SessionRevision;
  after: SessionRevision;
  totalTransitions: number;
}

export function startHistory(analysis: Analysis): SessionRevision[] {
  return [{ version: 1, kind: 'analysis', analysis }];
}

export function appendReply(
  history: readonly SessionRevision[],
  patch: PatchOutput,
): SessionRevision[] {
  const current = history[history.length - 1];
  if (!current) {
    throw new Error('Cannot append reply before an initial analysis.');
  }
  if (patch.source === current.analysis.source) {
    throw new Error('Duplicate revision: reply did not extend the current source.');
  }
  const expectedPrefix = `${current.analysis.source}\n`;
  if (!patch.source.startsWith(expectedPrefix) || patch.source.length <= expectedPrefix.length) {
    throw new Error('Stale patch: source does not extend the current revision.');
  }
  if (patch.analysis.source !== patch.source) {
    throw new Error('Patch analysis source mismatch.');
  }
  return [
    ...history,
    {
      version: current.version + 1,
      kind: 'reply',
      analysis: patch.analysis,
      patch,
    },
  ];
}

export function appendDecision(
  history: readonly SessionRevision[],
  analysis: Analysis,
  decisionRecordId: string,
): SessionRevision[] {
  const current = history[history.length - 1];
  if (!current) {
    throw new Error('Cannot record decision before an initial analysis.');
  }
  if (!decisionRecordId) {
    throw new Error('Decision record ID is required.');
  }
  if (analysis.source !== current.analysis.source) {
    throw new Error('Stale decision: source changed since the current revision.');
  }
  return [
    ...history,
    {
      version: current.version + 1,
      kind: 'decision',
      analysis,
      decisionRecordId,
    },
  ];
}

export function getAdjacentTransition(
  history: readonly SessionRevision[],
  index: number,
): AdjacentTransition | undefined {
  if (history.length < 2) return undefined;
  const maxIndex = history.length - 2;
  const clamped = Math.max(0, Math.min(index, maxIndex));
  return {
    index: clamped,
    before: history[clamped]!,
    after: history[clamped + 1]!,
    totalTransitions: history.length - 1,
  };
}
