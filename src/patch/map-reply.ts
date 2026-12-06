import type { Analysis, Diagnostic, ReplyMapping } from '../contract/schemas';

function inReply(diagnostic: Diagnostic, replyStart: number): boolean {
  return Boolean(diagnostic.quote && diagnostic.quote.start >= replyStart);
}

export function mapReply(before: Analysis, after: Analysis, replyStart: number): ReplyMapping {
  const replyDiagnostics = after.diagnostics.filter(diagnostic => inReply(diagnostic, replyStart));
  const questions = new Map([...before.questions, ...after.questions].map(question => [question.slot, question]));
  const confirmedBySlot = new Map<string, Diagnostic[]>();

  for (const diagnostic of replyDiagnostics) {
    if (diagnostic.status !== 'ok' || !diagnostic.slot || !questions.has(diagnostic.slot)) continue;
    const matches = confirmedBySlot.get(diagnostic.slot) ?? [];
    matches.push(diagnostic);
    confirmedBySlot.set(diagnostic.slot, matches);
  }

  if (confirmedBySlot.size) {
    return {
      status: 'mapped',
      mappings: [...confirmedBySlot.entries()]
        .map(([slot, diagnostics]) => ({
          slot,
          questionRuleId: questions.get(slot)!.ruleId,
          diagnosticIds: diagnostics.sort((a, b) => a.quote!.start - b.quote!.start).map(diagnostic => diagnostic.id),
        }))
        .sort((a, b) => a.slot.localeCompare(b.slot)),
    };
  }

  const unclear = replyDiagnostics.filter(diagnostic => diagnostic.status === 'warning' && diagnostic.slot && questions.has(diagnostic.slot));
  if (unclear.length) {
    return {
      status: 'ambiguous',
      candidateSlots: [...new Set(unclear.map(diagnostic => diagnostic.slot!))].sort(),
      diagnosticIds: unclear.sort((a, b) => a.quote!.start - b.quote!.start || a.id.localeCompare(b.id)).map(diagnostic => diagnostic.id),
    };
  }

  return { status: 'unmapped', diagnosticIds: replyDiagnostics.map(diagnostic => diagnostic.id) };
}
