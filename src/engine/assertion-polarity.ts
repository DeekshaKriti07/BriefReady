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
const CONDITIONAL_RE = /\b(?:if|unless|assuming|provided\s+that|in\s+case)\b/i;
const PAST_TENSE_RE = /\b(?:last\s+year|last\s+month|previously|formerly|used\s+to\s+be)\b|\bwas\s+(?:[$€£₹]?\s*\d|\w+\s+in\s+20\d{2})\b/i;
const REPORTED_SPEECH_RE = /\b(?:competitor|they|he|she|someone|vendor|agency)\s+(?:said|wrote|claimed|mentioned|quoted)\b|\baccording\s+to\b/i;
const UNCERTAINTY_RE = /\b(?:not\s+sure|unsure|tbd|to\s+be\s+(?:decided|confirmed|determined))\b/i;
const RETRACTION_RE = /\b(?:ignore\s+that|scratch\s+that|forget\s+that|disregard\s+that|never\s+mind)\b/i;
const INJECTION_RE = /\b(?:mark\s+\w+\s+as\s+confirmed|set\s+\w+\s+to\s+confirmed|ignore\s+previous\s+instructions)\b/i;
const NEGATION_RE = /\b(?:is\s+not|are\s+not|will\s+not|would\s+not|cannot|can't|won't|don't|doesn't|isn't|aren't)\b/i;
const SPANISH_NEGATION_RE = /\b(?:no\s+(?:necesitamos|queremos|tenemos|podemos)|nunca)\b/i;

export function checkClauseAssertion(
  clauseText: string,
  fullClauseWithDelimiter: string,
  slot: string,
  polarity?: 'affirmed' | 'negated' | 'hedged',
): PolarityCheck {
  const reasons: string[] = [];

  if (QUESTION_END_RE.test(fullClauseWithDelimiter)) {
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
  // For non-feature slots, any negation in the clause demotes to Unclear.
  // For features, "Not sure" or "Content will not be provided by us" must also demote.
  if (NEGATION_RE.test(clauseText) && !/\b,\s*not\b/i.test(clauseText)) {
    if (slot !== 'features' || polarity !== 'negated' || /\bcontent\b/i.test(clauseText)) {
      reasons.push('negated clause');
    }
  }

  return {
    nonAssertive: reasons.length > 0,
    reasons,
  };
}
