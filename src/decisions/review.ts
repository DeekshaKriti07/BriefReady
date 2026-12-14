import type { Analysis, Brief, Conflict, DecisionRecord } from '../contract/schemas';
import { computeCompletenessScore, loadPack } from '../engine/analyze';
import { tryAssertEvidence } from '../engine/evidence-guard';
import { rank } from '../questions/rank';

export interface DecisionInput {
  conflictId: string;
  selectedDiagnosticId?: string;
  rationale?: string;
  decidedBy?: string;
  sourceId?: string;
  now?: () => string;
}

function quotesMatch(
  a: { start: number; end: number; text: string },
  b: { start: number; end: number; text: string },
): boolean {
  return a.start === b.start && a.end === b.end && a.text === b.text;
}

function isRecordValidForConflict(
  record: DecisionRecord,
  conflict: Conflict,
  analysis: Analysis,
): boolean {
  if (record.status !== 'selected' || !record.selectedDiagnosticId || !record.quote) return false;
  if (record.slot !== conflict.slot) return false;
  const diagnostic = analysis.diagnostics.find(item => item.id === record.selectedDiagnosticId);
  const matchedSource = diagnostic?.sourceId ? analysis.sources?.find(s => s.id === diagnostic.sourceId) : undefined;
  const checkSource = matchedSource
    ? { id: matchedSource.id, text: matchedSource.text, eligibility: matchedSource.eligibility }
    : { id: 'src:active', text: analysis.source, eligibility: 'accepted' as const };
  if (!tryAssertEvidence(checkSource, { sourceId: checkSource.id, quote: record.quote })) {
    return false;
  }
  const evidenceMatch = conflict.evidence.some(
    item => item.diagnosticId === record.selectedDiagnosticId && quotesMatch(item.quote, record.quote!),
  );
  if (!evidenceMatch) return false;
  return Boolean(
    diagnostic?.quote &&
      diagnostic.slot === conflict.slot &&
      quotesMatch(diagnostic.quote, record.quote),
  );
}

export function activeDecisionForConflict(
  analysis: Analysis,
  history: readonly DecisionRecord[],
  conflictId: string,
): DecisionRecord | undefined {
  const conflict = analysis.conflicts.find(item => item.id === conflictId);
  if (!conflict) return undefined;
  let latest: DecisionRecord | undefined;
  for (const record of history) {
    if (record.conflictId !== conflictId) continue;
    if (!latest || record.revision > latest.revision) {
      latest = record;
    }
  }
  if (!latest) return undefined;
  return isRecordValidForConflict(latest, conflict, analysis) ? latest : undefined;
}

export function applyDecisionHistory(
  base: Analysis,
  history: readonly DecisionRecord[],
): Analysis {
  const activeBySlot = new Map<string, { conflict: Conflict; record: DecisionRecord }>();
  const resolvedConflictIds = new Set<string>();

  for (const conflict of base.conflicts) {
    const active = activeDecisionForConflict(base, history, conflict.id);
    if (active) {
      activeBySlot.set(conflict.slot, { conflict, record: active });
      resolvedConflictIds.add(conflict.id);
    }
  }

  const fields: Brief['fields'] = base.brief.fields.map(field => {
    const resolved = activeBySlot.get(field.slot);
    if (!resolved) {
      const hasUnresolvedConflict = base.conflicts.some(
        c => c.slot === field.slot && !resolvedConflictIds.has(c.id),
      );
      if (hasUnresolvedConflict) {
        return { slot: field.slot, status: 'unresolved', value: 'To be confirmed', evidenceIds: [] };
      }
      return field;
    }
    return {
      slot: field.slot,
      status: 'settled',
      value: resolved.record.quote!.text,
      evidenceIds: [resolved.record.selectedDiagnosticId!],
    };
  });

  const brief: Brief = {
    fields,
    checklist: fields
      .filter(f => f.status === 'settled')
      .map(f => ({ text: f.value, evidenceIds: f.evidenceIds })),
  };

  const pack = loadPack(base.packId);
  const questions = rank(pack, base.diagnostics, brief, base.conflicts);
  const conflictedSlots = new Set(base.conflicts.map(c => c.slot));
  const blockers = [
    ...brief.fields
      .filter(f => f.status === 'unresolved' && !conflictedSlots.has(f.slot))
      .map(f => f.slot),
    ...base.conflicts.filter(c => !resolvedConflictIds.has(c.id)).map(c => c.id),
    ...base.diagnostics.filter(d => d.ruleId === 'BR-000' && !d.readByYou).map(d => d.id),
  ];
  const settled = brief.fields.filter(f => f.status === 'settled').length;

  return {
    ...base,
    brief,
    questions,
    settled,
    total: brief.fields.length,
    completenessScore: computeCompletenessScore(pack, brief),
    blockers,
    gate: blockers.length ? 'BLOCKED' : 'READY',
    ...(history.length ? { decisionHistory: [...history] } : {}),
  };
}

export function reviewDecision(
  base: Analysis,
  history: readonly DecisionRecord[],
  input: DecisionInput,
): { analysis: Analysis; history: DecisionRecord[] } {
  const conflict = base.conflicts.find(item => item.id === input.conflictId);
  if (!conflict) {
    throw new Error(`Unknown conflict: ${input.conflictId}`);
  }

  let previousForConflict: DecisionRecord | undefined;
  let maxRevision = 0;
  for (const record of history) {
    if (record.revision > maxRevision) maxRevision = record.revision;
    if (record.conflictId === conflict.id && (!previousForConflict || record.revision > previousForConflict.revision)) {
      previousForConflict = record;
    }
  }
  const revision = maxRevision + 1;
  const id = `${conflict.id}:rev-${revision}`;

  const sourceId = input.sourceId ?? conflict.evidence.find(item => item.diagnosticId === input.selectedDiagnosticId)?.sourceId ?? 'src:request:1';
  const decidedBy = input.decidedBy?.trim() || 'user';
  const timestamp = (input.now ?? (() => new Date().toISOString()))();
  const rationale = input.rationale?.trim() ? input.rationale.trim() : undefined;

  let nextRecord: DecisionRecord;
  if (input.selectedDiagnosticId !== undefined) {
    const evidence = conflict.evidence.find(item => item.diagnosticId === input.selectedDiagnosticId);
    if (!evidence) {
      throw new Error(`Diagnostic ${input.selectedDiagnosticId} is not part of conflict ${conflict.id}`);
    }
    nextRecord = {
      id,
      conflictId: conflict.id,
      slot: conflict.slot,
      selectedDiagnosticId: evidence.diagnosticId,
      quote: { ...evidence.quote },
      sourceId,
      ...(rationale ? { rationale } : {}),
      decidedBy,
      timestamp,
      chosenQuoteRef: { sourceId, quote: { ...evidence.quote } },
      revision,
      ...(previousForConflict ? { previousId: previousForConflict.id } : {}),
      status: 'selected',
      reviewedByUser: true,
    };
  } else {
    nextRecord = {
      id,
      conflictId: conflict.id,
      slot: conflict.slot,
      sourceId,
      ...(rationale ? { rationale } : {}),
      decidedBy,
      timestamp,
      revision,
      ...(previousForConflict ? { previousId: previousForConflict.id } : {}),
      status: 'cleared',
      reviewedByUser: true,
    };
  }

  const nextHistory = [...history, nextRecord];
  const analysis = applyDecisionHistory(base, nextHistory);
  return { analysis, history: nextHistory };
}
