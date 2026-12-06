import { z } from 'zod';
// Avoid optional runtime code generation under the restrictive content policy.
z.config({ jitless: true });

const Id = z.string().min(1);
const RuleId = z.string().regex(/^BR-\d{3}$/);
const Count = z.number().int().nonnegative();
export const QuoteSchema = z.strictObject({ text: z.string().min(1), start: Count, end: Count })
  .refine(q => q.end > q.start && q.end - q.start === q.text.length, { message: 'Quote span must match its UTF-16 text length', path: ['end'] });
export const DiagnosticSchema = z.strictObject({
  id: Id, ruleId: RuleId, slot: Id.optional(), status: z.enum(['ok', 'warning', 'error']),
  quote: QuoteSchema.optional(), trace: z.array(z.string().min(1)).min(1), dependencies: z.array(Id),
  readByYou: z.boolean().optional(),
}).superRefine((d, ctx) => {
  if (d.status === 'error' ? d.quote !== undefined : d.quote === undefined)
    ctx.addIssue({ code: 'custom', path: ['quote'], message: 'Confirmed/Unclear require a quote; Missing must not have one' });
});
export const SlotSchema = z.strictObject({
  id: Id, label: z.string().min(1), weight: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  advisory: z.boolean(), requiresDeclaration: z.boolean(), question: z.string().min(1).optional(),
});
const Tokens = z.array(z.string().min(1)).min(1);
export const PatternSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('phrase'), tokens: Tokens }),
  z.strictObject({ type: z.literal('number+noun'), nouns: Tokens }),
  z.strictObject({ type: z.literal('list'), introducers: Tokens, separators: Tokens }),
  z.strictObject({ type: z.literal('date'), introducers: Tokens, months: Tokens, relativeTerms: Tokens }),
]);
export const PackSchema = z.strictObject({
  id: z.enum(['website', 'general']), version: z.string().min(1), slots: z.array(SlotSchema).min(1),
  rules: z.array(z.strictObject({
    id: RuleId, slot: Id.optional(), pattern: PatternSchema.optional(),
    alternatives: z.array(Tokens).optional(), capture: z.enum(['match', 'clause', 'tail']).optional(),
    kind: z.enum(['match', 'residue', 'relativeDate', 'complexity']).optional(),
    dependsOn: z.array(Id).optional(), status: z.enum(['ok', 'warning', 'error']), blocking: z.boolean(),
  }).refine(rule => rule.kind && rule.kind !== 'match' || rule.pattern !== undefined, { message: 'Match rules require a token pattern', path: ['pattern'] })).min(1),
  ignored: z.array(z.string().min(1)), filler: z.array(z.string().min(1)).optional(), hedges: Tokens, negations: Tokens,
  settings: z.strictObject({ negationWindow: Count, simpleFeatureThreshold: Count }),
}).superRefine((pack, ctx) => {
  const slots = new Set<string>();
  pack.slots.forEach((slot, i) => {
    if (slots.has(slot.id)) ctx.addIssue({ code: 'custom', path: ['slots', i, 'id'], message: 'Duplicate slot ID' });
    slots.add(slot.id);
  });
  const rules = new Set<string>();
  pack.rules.forEach((rule, i) => {
    if (rules.has(rule.id)) ctx.addIssue({ code: 'custom', path: ['rules', i, 'id'], message: 'Duplicate rule ID' });
    if (rule.slot && !slots.has(rule.slot)) ctx.addIssue({ code: 'custom', path: ['rules', i, 'slot'], message: 'Unknown slot reference' });
    for (const dependency of rule.dependsOn ?? []) {
      if (!slots.has(dependency)) ctx.addIssue({ code: 'custom', path: ['rules', i, 'dependsOn'], message: 'Unknown dependency slot' });
    }
    rules.add(rule.id);
  });
});
const FieldSchema = z.discriminatedUnion('status', [
  z.strictObject({ slot: Id, status: z.literal('settled'), value: z.string().min(1), evidenceIds: z.array(Id).min(1) }),
  z.strictObject({ slot: Id, status: z.literal('unresolved'), value: z.literal('To be confirmed'), evidenceIds: z.array(Id).length(0) }),
]);
export const BriefSchema = z.strictObject({
  fields: z.array(FieldSchema),
  checklist: z.array(z.strictObject({ text: z.string().min(1), evidenceIds: z.array(Id).min(1) })),
});
export const QuestionSchema = z.strictObject({
  ruleId: RuleId, slot: Id, text: z.string().min(1), severity: z.union([z.literal(1), z.literal(2)]),
  weight: z.union([z.literal(1), z.literal(2), z.literal(3)]), dependents: Count, priority: Count,
}).refine(q => q.priority === 10 * q.severity + 3 * q.weight + 2 * q.dependents, { path: ['priority'], message: 'Priority must equal 10*S + 3*T + 2*D' });

const SourceText = z.string().max(20000, 'Keep the complete request within 20,000 characters.').refine(text => text.trim().length > 0, 'Paste a project request first.');
export const AnalyzeOptionsSchema = z.strictObject({
  pack: z.enum(['website', 'general']).optional(),
  declaredContentOwner: z.boolean().optional(),
  referenceDate: z.iso.date().optional(),
});
function validateAnalysisInvariants(
  data: {
    source: string;
    diagnostics: z.infer<typeof DiagnosticSchema>[];
    ignored: z.infer<typeof QuoteSchema>[];
    brief: z.infer<typeof BriefSchema>;
    settled: number;
    total: number;
    percent: number;
    gate: 'READY' | 'BLOCKED';
    blockers: string[];
  },
  ctx: z.RefinementCtx,
  settledPath: (string | number)[],
  gatePath: (string | number)[],
): void {
  const spans = [...data.diagnostics.flatMap(d => d.quote ? [d.quote] : []), ...data.ignored];
  if (spans.some(q => data.source.slice(q.start, q.end) !== q.text || q.end > data.source.length))
    ctx.addIssue({ code: 'custom', path: ['diagnostics'], message: 'Every quote must equal its exact source substring' });
  if (data.total !== data.brief.fields.length || data.settled !== data.brief.fields.filter(f => f.status === 'settled').length || data.percent !== Math.round(100 * data.settled / data.total))
    ctx.addIssue({ code: 'custom', path: settledPath, message: 'Readiness must reflect settled brief decisions' });
  if ((data.gate === 'READY') !== (data.blockers.length === 0))
    ctx.addIssue({ code: 'custom', path: gatePath, message: 'Gate must agree with blocker list' });
}

export const AnalysisSchema = z.strictObject({
  source: SourceText, packId: z.enum(['website', 'general']), diagnostics: z.array(DiagnosticSchema),
  ignored: z.array(QuoteSchema), brief: BriefSchema, questions: z.array(QuestionSchema),
  settled: Count, total: z.number().int().positive(), percent: z.number().int().min(0).max(100),
  blockers: z.array(Id), gate: z.enum(['READY', 'BLOCKED']),
}).superRefine((result, ctx) => validateAnalysisInvariants(result, ctx, ['settled'], ['gate']));

export const ReadinessSchema = z.strictObject({
  settled: Count,
  total: z.number().int().positive(),
  percent: z.number().int().min(0).max(100),
  gate: z.enum(['READY', 'BLOCKED']),
});

export const JsonExportSchema = z.strictObject({
  schemaVersion: z.literal('1.0.0'),
  packId: z.enum(['website', 'general']),
  source: SourceText,
  readiness: ReadinessSchema,
  blockers: z.array(Id),
  brief: BriefSchema,
  diagnostics: z.array(DiagnosticSchema),
  ignored: z.array(QuoteSchema),
  questions: z.array(QuestionSchema),
}).superRefine((data, ctx) => {
  validateAnalysisInvariants({ ...data, ...data.readiness }, ctx, ['readiness', 'settled'], ['readiness', 'gate']);
  const byId = new Map(data.diagnostics.map(d => [d.id, d]));
  for (const [index, field] of data.brief.fields.entries()) {
    if (field.status !== 'settled') continue;
    const valid = field.evidenceIds.every(id => {
      const d = byId.get(id);
      return d?.status === 'ok' && d.slot === field.slot && d.quote?.text === field.value;
    });
    if (!valid)
      ctx.addIssue({ code: 'custom', path: ['brief', 'fields', index, 'evidenceIds'], message: 'Settled brief field must match verified ok diagnostic evidence' });
  }
  for (const [index, item] of data.brief.checklist.entries()) {
    const valid = item.evidenceIds.every(id => {
      const d = byId.get(id);
      return d?.status === 'ok' && d.quote?.text === item.text;
    });
    if (!valid)
      ctx.addIssue({ code: 'custom', path: ['brief', 'checklist', index, 'evidenceIds'], message: 'Checklist item must match verified ok diagnostic evidence' });
  }
});
export const ReviewInputSchema = z.strictObject({
  source: SourceText, options: AnalyzeOptionsSchema.default({}), readByYouIds: z.array(Id).max(20000).default([]),
});
export const PatchInputSchema = z.strictObject({
  source: SourceText,
  reply: z.string().max(20000).refine(text => text.trim().length > 0, 'Paste the client reply first.'),
  options: AnalyzeOptionsSchema.default({}), replyAuthor: z.literal('client'),
  declareReplyContentOwner: z.boolean().default(false), readByYouIds: z.array(Id).max(20000).default([]),
}).refine(input => input.source.length + 1 + input.reply.length <= 20000, { path: ['reply'], message: 'The request plus line break and reply must stay within 20,000 characters.' });
export const FieldChangeSchema = z.strictObject({
  slot: Id, before: FieldSchema, after: FieldSchema, reason: z.string().min(1),
});

export const PatchResultSchema = z.strictObject({
  source: z.string().max(20000), brief: BriefSchema, added: z.array(Id), removed: z.array(Id), changed: z.array(Id),
  explanations: z.array(z.strictObject({ diagnosticId: Id, reason: z.string().min(1) })),
  beforeSettled: Count, afterSettled: Count, total: z.number().int().positive(), deltaPoints: z.number().int(),
  gate: z.enum(['READY', 'BLOCKED']), blockers: z.array(Id),
}).superRefine((p, ctx) => {
  const explained = new Set(p.explanations.map(e => e.diagnosticId));
  if ([...p.added, ...p.removed, ...p.changed].some(id => !explained.has(id)))
    ctx.addIssue({ code: 'custom', path: ['explanations'], message: 'Every diagnostic change needs an explanation' });
  if ((p.gate === 'READY') !== (p.blockers.length === 0))
    ctx.addIssue({ code: 'custom', path: ['gate'], message: 'Gate must agree with blocker list' });
  if (p.beforeSettled > p.total || p.afterSettled > p.total)
    ctx.addIssue({ code: 'custom', path: ['total'], message: 'Settled counts cannot exceed total' });
  const delta = Math.round(100 * p.afterSettled / p.total) - Math.round(100 * p.beforeSettled / p.total);
  if (p.deltaPoints !== delta) ctx.addIssue({ code: 'custom', path: ['deltaPoints'], message: 'Delta must equal difference of rounded readiness percentages' });
});
export const PatchOutputSchema = PatchResultSchema.safeExtend({
  analysis: AnalysisSchema, options: AnalyzeOptionsSchema, fieldChanges: z.array(FieldChangeSchema),
}).superRefine((result, ctx) => {
  if (result.source !== result.analysis.source || result.gate !== result.analysis.gate || JSON.stringify(result.brief) !== JSON.stringify(result.analysis.brief) || JSON.stringify(result.blockers) !== JSON.stringify(result.analysis.blockers))
    ctx.addIssue({ code: 'custom', path: ['analysis'], message: 'Patch summary must agree with updated analysis' });
});

export const ExtractionFormatSchema = z.enum(['txt', 'md', 'docx']);
export const ExtractionMethodSchema = z.enum(['utf8-text', 'mammoth-raw-text']);
export const ExtractionTrustSchema = z.enum(['text-layer', 'ocr-unverified']);
export const ExtractionResultSchema = z.strictObject({
  filename: z.string().min(1),
  format: ExtractionFormatSchema,
  method: ExtractionMethodSchema,
  text: SourceText,
  trust: ExtractionTrustSchema,
  humanReviewed: z.boolean(),
  metadata: z.strictObject({
    byteLength: Count,
    characterCount: z.number().int().positive().max(20000),
    bomStripped: z.boolean(),
    lineEndings: z.enum(['lf', 'crlf', 'cr', 'mixed', 'none']),
  }),
  warnings: z.array(z.string().min(1)),
}).superRefine((result, ctx) => {
  if (result.metadata.characterCount !== result.text.length) {
    ctx.addIssue({
      code: 'custom',
      path: ['metadata', 'characterCount'],
      message: 'Character count must equal UTF-16 text length',
    });
  }
});

export type AnalyzeOptions = z.infer<typeof AnalyzeOptionsSchema>;
export type Analysis = z.infer<typeof AnalysisSchema>;
export type ReviewInput = z.infer<typeof ReviewInputSchema>;
export type PatchInput = z.infer<typeof PatchInputSchema>;
export type PatchOutput = z.infer<typeof PatchOutputSchema>;
export type FieldChange = z.infer<typeof FieldChangeSchema>;

export type Diagnostic = z.infer<typeof DiagnosticSchema>;
export type Slot = z.infer<typeof SlotSchema>;
export type Pack = z.infer<typeof PackSchema>;
export type Brief = z.infer<typeof BriefSchema>;
export type Question = z.infer<typeof QuestionSchema>;
export type PatchResult = z.infer<typeof PatchResultSchema>;
export type JsonExport = z.infer<typeof JsonExportSchema>;
export type ExtractionFormat = z.infer<typeof ExtractionFormatSchema>;
export type ExtractionResult = z.infer<typeof ExtractionResultSchema>;
