/**
 * Deterministic assertion-polarity and modality checks.
 * Demotes non-assertive clauses (questions, negations, conditionals, past tense,
 * reported speech, uncertainty, retractions, and prompt-injection imperatives)
 * to `warning` (Unclear) so they never settle a brief field as confirmed fact.
 */

export interface PolarityCheck {
  nonAssertive: boolean;
  reasons: string[];
}

const QUESTION_END_RE = /(?<!\?)\?\s*$/;
const INDIRECT_QUESTION_RE = /^\s*(?:can|could|would|will)\s+you\s+(?:tell|let|confirm|clarify|say)\b/i;
const CONDITIONAL_RE = /\b(?:if|unless|assuming|provided\s+that|in\s+case|once\s+approved|when\s+approved)\b/i;
const PAST_TENSE_RE = /\b(?:last\s+year|last\s+month|previously|formerly|used\s+to\s+be)\b|\b(?:previous|old|prior|former)\s+(?:website|site|app|system)\b|\bwas\s+(?:[$€£₹]?\s*\d|\w+\s+in\s+20\d{2})\b/i;
const REPORTED_SPEECH_RE = /\b(?:competitor|they|he|she|someone|vendor|agency)\s+(?:said|wrote|claimed|mentioned|quoted)\b|\b(?:competitor|competitor's|rival)\s+(?:website|site|app|store)\b|\baccording\s+to\b/i;
const UNCERTAINTY_RE = /\b(?:not\s+sure|unsure|tbd|to\s+be\s+(?:decided|confirmed|determined)|not\s+decided|not\s+defined)\b|\bbetween\s+[$€£₹]?\s*\d[\d,.kKmM]*\s+(?:and|to|-)\s+[$€£₹]?\s*\d/i;
const RETRACTION_RE = /\b(?:ignore\s+that|scratch\s+that|forget\s+that|disregard\s+that|never\s+mind)\b/i;
const INJECTION_RE = /\b(?:mark\s+\w+\s+as\s+confirmed|set\s+\w+\s+to\s+confirmed|ignore\s+previous\s+instructions)\b/i;
const NEGATION_RE = /\b(?:is\s+not|are\s+not|will\s+not|would\s+not|have\s+not|has\s+not|had\s+not|have\s+no|has\s+no|no\s+longer|never|cannot|can't|won't|don't|doesn't|isn't|aren't|pas\s+de|kein(?:e|en)?)\b/i;
const SPANISH_NEGATION_RE = /\b(?:no\s+(?:necesitamos|queremos|tenemos|podemos)|nunca)\b/i;

export function checkClauseAssertion(
  clauseText: string,
  fullClauseWithDelimiter: string,
  slot: string,
  polarity?: 'affirmed' | 'negated' | 'hedged',
  matchOffsetInClause = 0,
): PolarityCheck {
  const reasons: string[] = [];

  if (QUESTION_END_RE.test(fullClauseWithDelimiter) || INDIRECT_QUESTION_RE.test(clauseText)) {
    reasons.push('interrogative clause (?)');
  }
  if (CONDITIONAL_RE.test(clauseText)) {
    reasons.push('conditional clause');
  }
  if (PAST_TENSE_RE.test(clauseText)) {
    reasons.push('past-tense / historical statement');
  }
  if (REPORTED_SPEECH_RE.test(clauseText)) {
    reasons.push('third-party / reported speech');
  }
  if (UNCERTAINTY_RE.test(clauseText)) {
    reasons.push('uncertain / hedged wording');
  }
  if (RETRACTION_RE.test(clauseText)) {
    reasons.push('retraction / correction');
  }
  if (INJECTION_RE.test(clauseText)) {
    reasons.push('imperative / prompt-injection wording');
  }
  if (SPANISH_NEGATION_RE.test(clauseText)) {
    reasons.push('non-English negation');
  }
  // Narrow negation to a local window around the match (or sub-clause) so "deadline is X and we cannot move it" is not over-demoted.
  const localWindow = clauseText.slice(Math.max(0, matchOffsetInClause - 32), matchOffsetInClause + 40);
  if (NEGATION_RE.test(localWindow) && !/\b,\s*not\b/i.test(localWindow)) {
    if (slot !== 'features' || polarity !== 'negated' || /\b(?:content|never\s+exceed|not\s+decided)\b/i.test(localWindow)) {
      reasons.push('negated clause');
    }
  }

  return {
    nonAssertive: reasons.length > 0,
    reasons,
  };
}
