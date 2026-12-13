import type { Analysis, Diagnostic, ReplyMapping } from '../contract/schemas';

function inReply(diagnostic: Diagnostic, replyStart: number): boolean {
  return Boolean((!diagnostic.sourceId || diagnostic.sourceId === 'src:request:1') && diagnostic.quote && diagnostic.quote.start >= replyStart);
}

export function mapReply(before: Analysis, after: Analysis, replyStart: number): ReplyMapping {
  const replyDiagnostics = after.diagnostics.filter(diagnostic => inReply(diagnostic, replyStart));
  const questions = new Map([...before.questions, ...after.questions].map(question => [question.slot, question]));
  const confirmedBySlot = new Map<string, Diagnostic[]>();
  const unresolvedBySlot = new Map<string, { diagnosticIds: string[]; reason: 'ambiguous' | 'conflict' }>();

  for (const conflict of after.conflicts) {
    if (!conflict.evidence.some(evidence => (!evidence.sourceId || evidence.sourceId === 'src:request:1') && evidence.quote.start >= replyStart)) continue;
    unresolvedBySlot.set(conflict.slot, { diagnosticIds: conflict.evidence.map(evidence => evidence.diagnosticId), reason: 'conflict' });
  }

  for (const diagnostic of replyDiagnostics) {
    if (diagnostic.status !== 'ok' || !diagnostic.slot || !questions.has(diagnostic.slot) || unresolvedBySlot.has(diagnostic.slot)) continue;
    const matches = confirmedBySlot.get(diagnostic.slot) ?? [];
    matches.push(diagnostic);
    confirmedBySlot.set(diagnostic.slot, matches);
  }

  for (const diagnostic of replyDiagnostics) {
    if (diagnostic.status !== 'warning' || !diagnostic.slot || !questions.has(diagnostic.slot) || unresolvedBySlot.has(diagnostic.slot)) continue;
    const current = unresolvedBySlot.get(diagnostic.slot) ?? { diagnosticIds: [], reason: 'ambiguous' as const };
    current.diagnosticIds.push(diagnostic.id);
    unresolvedBySlot.set(diagnostic.slot, current);
  }

  if (confirmedBySlot.size) {
    const unresolved = [...unresolvedBySlot.entries()].map(([slot, value]) => ({ slot, ...value })).sort((a, b) => a.slot.localeCompare(b.slot));
    return {
      status: 'mapped',
      confidence: unresolved.length ? 'candidate' : 'exact',
      reason: unresolved.length
        ? 'Explicit reply wording matched open question(s); ambiguous or conflicting portion remains unresolved.'
        : 'Explicit verified reply wording matched open question(s).',
      mappings: [...confirmedBySlot.entries()]
        .map(([slot, diagnostics]) => ({
          slot,
          questionRuleId: questions.get(slot)!.ruleId,
          diagnosticIds: diagnostics.sort((a, b) => a.quote!.start - b.quote!.start).map(diagnostic => diagnostic.id),
        }))
        .sort((a, b) => a.slot.localeCompare(b.slot)),
      ...(unresolved.length ? { unresolved } : {}),
    };
  }

  if (unresolvedBySlot.size) {
    const unresolved = [...unresolvedBySlot.entries()].sort(([a], [b]) => a.localeCompare(b));
    const startById = new Map(after.diagnostics.map(diagnostic => [diagnostic.id, diagnostic.quote?.start ?? Number.MAX_SAFE_INTEGER]));
    return {
      status: 'ambiguous',
      confidence: 'needs_choice',
      reason: 'Ambiguous or competing reply wording points to open question(s); explicit user choice required.',
      candidateSlots: unresolved.map(([slot]) => slot),
      diagnosticIds: [...new Set(unresolved.flatMap(([, value]) => value.diagnosticIds))].sort((a, b) => (startById.get(a) ?? 0) - (startById.get(b) ?? 0) || a.localeCompare(b)),
    };
  }

  return {
    status: 'unmapped',
    confidence: 'unmapped',
    reason: 'No explicit answer matched an open question (acknowledgement, pronoun, or unrecognised wording).',
    diagnosticIds: replyDiagnostics.map(diagnostic => diagnostic.id),
  };
}
