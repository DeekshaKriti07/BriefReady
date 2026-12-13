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
  readByYou: z.boolean().optional(), polarity: z.enum(['negated', 'hedged']).optional(),
  canonicalValue: z.string().optional(),
  currency: z.string().optional(),
  constraint: z.string().optional(),
  line: z.number().int().positive().optional(),
  sourceId: Id.optional(),
}).superRefine((d, ctx) => {
  if (d.status === 'error' ? d.quote !== undefined : d.quote === undefined)
    ctx.addIssue({ code: 'custom', path: ['quote'], message: 'Confirmed/Unclear require a quote; Missing must not have one' });
});
export const ConflictSchema = z.strictObject({
  id: Id,
  slot: Id,
  evidence: z.array(z.strictObject({
    diagnosticId: Id,
    sourceId: Id.optional(),
    sourceRole: z.enum(['request', 'attachment', 'reply']).optional(),
    filename: z.string().optional(),
    quote: QuoteSchema,
  })).min(2),
});
export const DecisionRecordSchema = z.strictObject({
  id: Id,
  conflictId: Id,
  slot: Id,
  selectedDiagnosticId: Id.optional(),
  quote: QuoteSchema.optional(),
  sourceId: Id.optional(),
  rationale: z.string().max(1000).optional(),
  decidedBy: z.string().min(1).optional(),
  timestamp: z.string().min(1).optional(),
  chosenQuoteRef: z.strictObject({ sourceId: Id, quote: QuoteSchema }).optional(),
  revision: z.number().int().positive(),
  previousId: Id.optional(),
  status: z.enum(['selected', 'cleared']),
  reviewedByUser: z.literal(true),
}).superRefine((record, ctx) => {
  if (record.status === 'selected') {
    if (!record.selectedDiagnosticId) {
      ctx.addIssue({ code: 'custom', path: ['selectedDiagnosticId'], message: 'Selected decision must reference a diagnostic ID' });
    }
    if (!record.quote) {
      ctx.addIssue({ code: 'custom', path: ['quote'], message: 'Selected decision must include the exact quote' });
    }
  } else {
    if (record.selectedDiagnosticId !== undefined) {
      ctx.addIssue({ code: 'custom', path: ['selectedDiagnosticId'], message: 'Cleared decision must not reference a diagnostic ID' });
    }
    if (record.quote !== undefined) {
      ctx.addIssue({ code: 'custom', path: ['quote'], message: 'Cleared decision must not include a quote' });
    }
  }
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

const SourceText = z.string().max(50000, 'Keep the complete request within 50,000 characters.').refine(text => text.trim().length > 0, 'Paste a project request first.');
export const AnalyzeOptionsSchema = z.strictObject({
  pack: z.enum(['website', 'general']).optional(),
  declaredProjectType: z.enum(['auto', 'website', 'general']).optional(),
  declaredContentOwner: z.boolean().optional(),
  referenceDate: z.iso.date().optional(),
});
function quotesEqual(a: z.infer<typeof QuoteSchema>, b: z.infer<typeof QuoteSchema>): boolean {
  return a.start === b.start && a.end === b.end && a.text === b.text;
}
function isDecisionValidForConflict(
  record: z.infer<typeof DecisionRecordSchema>,
  conflict: z.infer<typeof ConflictSchema>,
  source: string,
  sourceMap?: Map<string, { text: string; eligibility: string }>,
): boolean {
  if (record.status !== 'selected' || !record.selectedDiagnosticId || !record.quote || record.slot !== conflict.slot) {
    return false;
  }
  const srcRecord = record.sourceId ? sourceMap?.get(record.sourceId) : undefined;
  if (srcRecord && srcRecord.eligibility !== 'accepted') return false;
  const targetText = srcRecord?.text ?? source;
  if (targetText.slice(record.quote.start, record.quote.end) !== record.quote.text) {
    return false;
  }
  return conflict.evidence.some(
    item => item.diagnosticId === record.selectedDiagnosticId && quotesEqual(item.quote, record.quote!),
  );
}
function validateAnalysisInvariants(
  data: {
    source: string;
    sources?: Array<{ id: string; text: string; eligibility: string }>;
    diagnostics: z.infer<typeof DiagnosticSchema>[];
    ignored: z.infer<typeof QuoteSchema>[];
    conflicts?: z.infer<typeof ConflictSchema>[];
    decisionHistory?: z.infer<typeof DecisionRecordSchema>[];
    brief: z.infer<typeof BriefSchema>;
    settled: number;
    total: number;
    gate: 'READY' | 'BLOCKED';
    blockers: string[];
  },
  ctx: z.RefinementCtx,
  settledPath: (string | number)[],
  gatePath: (string | number)[],
): void {
  const sourceMap = data.sources ? new Map(data.sources.map(s => [s.id, s])) : undefined;
  const resolveText = (sourceId?: string) => (sourceId && sourceMap?.get(sourceId)?.text) ?? data.source;
  const diagnosticBad = data.diagnostics.some(d => {
    if (!d.quote) return false;
    if (d.sourceId && sourceMap?.get(d.sourceId)?.eligibility !== 'accepted') return true;
    const text = resolveText(d.sourceId);
    return text.slice(d.quote.start, d.quote.end) !== d.quote.text || d.quote.end > text.length;
  });
  if (diagnosticBad || data.ignored.some(q => data.source.slice(q.start, q.end) !== q.text || q.end > data.source.length))
    ctx.addIssue({ code: 'custom', path: ['diagnostics'], message: 'Every quote must equal its exact source substring' });
  if (data.conflicts?.some(conflict => conflict.evidence.some(item => {
    if (item.sourceId && sourceMap?.get(item.sourceId)?.eligibility !== 'accepted') return true;
    const text = resolveText(item.sourceId);
    return text.slice(item.quote.start, item.quote.end) !== item.quote.text;
  })))
    ctx.addIssue({ code: 'custom', path: ['conflicts'], message: 'Every conflict quote must equal its exact source substring' });
  const latestByConflict = new Map<string, z.infer<typeof DecisionRecordSchema>>();
  for (const record of data.decisionHistory ?? []) {
    const existing = latestByConflict.get(record.conflictId);
    if (!existing || record.revision > existing.revision) {
      latestByConflict.set(record.conflictId, record);
    }
  }
  for (const [index, conflict] of (data.conflicts ?? []).entries()) {
    const latest = latestByConflict.get(conflict.id);
    const active = latest && isDecisionValidForConflict(latest, conflict, data.source, sourceMap) ? latest : undefined;
    const field = data.brief.fields.find(f => f.slot === conflict.slot);
    if (active) {
      if (field?.status !== 'settled' || field.value !== active.quote!.text || field.evidenceIds.length !== 1 || field.evidenceIds[0] !== active.selectedDiagnosticId) {
        ctx.addIssue({ code: 'custom', path: ['conflicts', index], message: 'Resolved conflict field must match its active reviewed decision' });
      }
      if (data.blockers.includes(conflict.id)) {
        ctx.addIssue({ code: 'custom', path: ['conflicts', index, 'id'], message: 'Resolved conflict must not remain in blockers' });
      }
    } else {
      if (field?.status !== 'unresolved') {
        ctx.addIssue({ code: 'custom', path: ['conflicts'], message: 'Conflicted fields must remain unresolved' });
      }
      if (!data.blockers.includes(conflict.id)) {
        ctx.addIssue({ code: 'custom', path: ['conflicts', index, 'id'], message: 'Every conflict must block readiness' });
      }
    }
  }
  const byId = new Map(data.diagnostics.map(diagnostic => [diagnostic.id, diagnostic]));
  const conflictIds = new Set((data.conflicts ?? []).map(conflict => conflict.id));
  for (const [index, blocker] of data.blockers.entries()) {
    if (blocker.startsWith('conflict:') && !conflictIds.has(blocker))
      ctx.addIssue({ code: 'custom', path: ['blockers', index], message: 'Conflict blocker must include its conflict explanation' });
  }
  for (const [conflictIndex, conflict] of (data.conflicts ?? []).entries()) {
    for (const [evidenceIndex, evidence] of conflict.evidence.entries()) {
      const diagnostic = byId.get(evidence.diagnosticId);
      if (!diagnostic?.quote || diagnostic.slot !== conflict.slot || diagnostic.quote.start !== evidence.quote.start || diagnostic.quote.end !== evidence.quote.end || diagnostic.quote.text !== evidence.quote.text)
        ctx.addIssue({ code: 'custom', path: ['conflicts', conflictIndex, 'evidence', evidenceIndex], message: 'Conflict evidence must match a diagnostic for the same slot' });
    }
  }
  if (data.total !== data.brief.fields.length || data.settled !== data.brief.fields.filter(f => f.status === 'settled').length)
    ctx.addIssue({ code: 'custom', path: settledPath, message: 'Readiness must reflect settled brief decisions' });
  if ((data.gate === 'READY') !== (data.blockers.length === 0))
    ctx.addIssue({ code: 'custom', path: gatePath, message: 'Gate must agree with blocker list' });
}

export const SourceEligibilitySchema = z.enum(['pending_review', 'accepted', 'rejected', 'needs_review']);
export const SourceRoleSchema = z.enum(['request', 'attachment', 'reply']);

export const PdfPageSpanSchema = z.strictObject({
  page: z.number().int().positive(),
  start: Count,
  end: Count,
  hasText: z.boolean(),
}).refine(p => p.end >= p.start, {
  message: 'PDF page end offset must be >= start offset',
  path: ['end'],
});

export const SourceRecordSchema = z.strictObject({
  id: Id,
  role: SourceRoleSchema,
  filename: z.string().min(1).optional(),
  format: z.enum(['typed', 'txt', 'md', 'docx', 'pdf']),
  eligibility: SourceEligibilitySchema,
  text: z.string(),
  revisionIntroduced: z.number().int().positive(),
  pages: z.array(PdfPageSpanSchema).optional(),
});

export const AnalysisSchema = z.strictObject({
  source: SourceText, packId: z.enum(['website', 'general']), packVersion: z.string().min(1).optional(),
  declaredProjectType: z.enum(['auto', 'website', 'general']).optional(),
  sources: z.array(SourceRecordSchema).optional(),
  diagnostics: z.array(DiagnosticSchema),
  ignored: z.array(QuoteSchema), conflicts: z.array(ConflictSchema), brief: BriefSchema, questions: z.array(QuestionSchema),
  settled: Count, total: z.number().int().positive(),
  completenessScore: z.number().min(0).max(100).optional(),
  blockers: z.array(Id), gate: z.enum(['READY', 'BLOCKED']),
  decisionHistory: z.array(DecisionRecordSchema).optional(),
}).superRefine((result, ctx) => validateAnalysisInvariants(result, ctx, ['settled'], ['gate']));

export const ExtractionFormatSchema = z.enum(['txt', 'md', 'docx', 'pdf']);
export const ExtractionMethodSchema = z.enum(['utf8-text', 'mammoth-raw-text', 'pdfjs-text']);
export const ExtractionTrustSchema = z.enum(['text-layer', 'ocr-unverified']);

export type PdfPageSpan = z.infer<typeof PdfPageSpanSchema>;

export function findPdfPagesForSpan(
  span: { start: number; end: number },
  pages: readonly PdfPageSpan[],
): number[] {
  return pages
    .filter(p => p.hasText && span.start >= p.start && span.end <= p.end)
    .map(p => p.page);
}

function validatePdfPageInvariants(
  pages: readonly PdfPageSpan[],
  pageCount: number | undefined,
  sourceText: string | undefined,
  ctx: z.RefinementCtx,
  pagesPath: (string | number)[],
  pageCountPath: (string | number)[],
): void {
  if (pageCount === undefined) {
    ctx.addIssue({
      code: 'custom',
      path: pageCountPath,
      message: 'PDF metadata must include pageCount',
    });
  } else if (pageCount !== pages.length) {
    ctx.addIssue({
      code: 'custom',
      path: pageCountPath,
      message: 'Page count must equal pages metadata length',
    });
  }
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i]!;
    if (p.page !== i + 1) {
      ctx.addIssue({
        code: 'custom',
        path: [...pagesPath, i, 'page'],
        message: 'PDF page numbers must be unique, ordered, and contiguous from 1',
      });
    }
    if ((sourceText !== undefined && p.end > sourceText.length) || (i > 0 && p.start < pages[i - 1]!.end)) {
      ctx.addIssue({
        code: 'custom',
        path: [...pagesPath, i, 'start'],
        message: 'PDF page offsets must be ordered and within extracted text bounds',
      });
    }
    if (p.hasText && (p.end <= p.start || (sourceText !== undefined && sourceText.slice(p.start, p.end).trim().length === 0))) {
      ctx.addIssue({
        code: 'custom',
        path: [...pagesPath, i, 'hasText'],
        message: 'PDF page with hasText=true must span non-empty text',
      });
    }
    if (!p.hasText && p.end !== p.start) {
      ctx.addIssue({
        code: 'custom',
        path: [...pagesPath, i, 'end'],
        message: 'PDF page with hasText=false must have an empty offset span',
      });
    }
  }
}

export const PdfSourceMetadataSchema = z.strictObject({
  pageCount: z.number().int().positive().max(100),
  pages: z.array(PdfPageSpanSchema).min(1).max(100),
}).superRefine((meta, ctx) => {
  validatePdfPageInvariants(meta.pages, meta.pageCount, undefined, ctx, ['pages'], ['pageCount']);
});

export const ExtractionProvenanceSchema = z.strictObject({
  format: ExtractionFormatSchema,
  pdf: PdfSourceMetadataSchema.optional(),
}).superRefine((p, ctx) => {
  if (p.format === 'pdf' && !p.pdf) {
    ctx.addIssue({ code: 'custom', path: ['pdf'], message: 'PDF provenance requires pdf page metadata' });
  }
  if (p.format !== 'pdf' && p.pdf !== undefined) {
    ctx.addIssue({ code: 'custom', path: ['pdf'], message: 'Non-PDF provenance must not include pdf page metadata' });
  }
});

export const EvidencePageReferenceSchema = z.strictObject({
  diagnosticId: Id,
  quote: QuoteSchema,
  pages: z.array(z.number().int().positive()),
});

export const PdfExportProvenanceSchema = z.strictObject({
  format: z.literal('pdf'),
  pageCount: z.number().int().positive().max(100),
  pages: z.array(PdfPageSpanSchema).min(1).max(100),
  evidencePages: z.array(EvidencePageReferenceSchema),
});

export const ReadinessSchema = z.strictObject({
  settled: Count,
  total: z.number().int().positive(),
  gate: z.enum(['READY', 'BLOCKED']),
});

export const JsonExportSchema = z.strictObject({
  schemaVersion: z.literal('1.2.0'),
  packId: z.enum(['website', 'general']),
  packVersion: z.string().min(1).optional(),
  declaredProjectType: z.enum(['auto', 'website', 'general']).optional(),
  completenessScore: z.number().min(0).max(100).optional(),
  sources: z.array(SourceRecordSchema).optional(),
  source: SourceText,
  readiness: ReadinessSchema,
  blockers: z.array(Id),
  brief: BriefSchema,
  diagnostics: z.array(DiagnosticSchema),
  ignored: z.array(QuoteSchema),
  conflicts: z.array(ConflictSchema),
  decisionHistory: z.array(DecisionRecordSchema).default([]),
  questions: z.array(QuestionSchema),
  sourceProvenance: PdfExportProvenanceSchema.optional(),
}).superRefine((data, ctx) => {
  validateAnalysisInvariants({ ...data, ...data.readiness }, ctx, ['readiness', 'settled'], ['readiness', 'gate']);
  const conflictById = new Map(data.conflicts.map(conflict => [conflict.id, conflict]));
  const sourceMap = new Map(data.sources?.map(source => [source.id, source]));
  const cleared = new Map(data.decisionHistory.filter(record => record.status === 'cleared').map(record => [record.conflictId, record.revision]));
  let lastRevision = 0;
  for (const [index, record] of data.decisionHistory.entries()) {
    if (record.revision <= lastRevision) {
      ctx.addIssue({ code: 'custom', path: ['decisionHistory', index, 'revision'], message: 'Decision history revisions must be monotonically increasing' });
    }
    lastRevision = record.revision;
    if (record.status === 'selected') {
      const conflict = conflictById.get(record.conflictId);
      if ((!conflict || !isDecisionValidForConflict(record, conflict, data.source, sourceMap)) && (cleared.get(record.conflictId) ?? 0) <= record.revision) {
        ctx.addIssue({ code: 'custom', path: ['decisionHistory', index], message: 'Selected decision record must match conflict evidence and exact source quote' });
      }
    }
  }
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
  if (!data.sourceProvenance) return;
  const prov = data.sourceProvenance;
  validatePdfPageInvariants(
    prov.pages,
    prov.pageCount,
    data.source,
    ctx,
    ['sourceProvenance', 'pages'],
    ['sourceProvenance', 'pageCount'],
  );
  const quotedDiagnostics = data.diagnostics.filter(d => d.quote !== undefined);
  if (prov.evidencePages.length !== quotedDiagnostics.length) {
    ctx.addIssue({
      code: 'custom',
      path: ['sourceProvenance', 'evidencePages'],
      message: 'Evidence page references must match every quoted diagnostic',
    });
  }
  const seenRefIds = new Set<string>();
  for (const [index, ref] of prov.evidencePages.entries()) {
    if (seenRefIds.has(ref.diagnosticId)) {
      ctx.addIssue({
        code: 'custom',
        path: ['sourceProvenance', 'evidencePages', index, 'diagnosticId'],
        message: 'Duplicate evidence page reference diagnostic ID',
      });
    }
    seenRefIds.add(ref.diagnosticId);
    const diagnostic = byId.get(ref.diagnosticId);
    if (!diagnostic || !diagnostic.quote) {
      ctx.addIssue({
        code: 'custom',
        path: ['sourceProvenance', 'evidencePages', index, 'diagnosticId'],
        message: 'Evidence page reference must correspond to an actual quoted diagnostic',
      });
      continue;
    }
    if (
      ref.quote.start !== diagnostic.quote.start ||
      ref.quote.end !== diagnostic.quote.end ||
      ref.quote.text !== diagnostic.quote.text
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['sourceProvenance', 'evidencePages', index, 'quote'],
        message: 'Evidence page reference quote must match the diagnostic quote',
      });
      continue;
    }
    const expectedPages = findPdfPagesForSpan(ref.quote, prov.pages);
    if (
      ref.pages.length !== expectedPages.length ||
      ref.pages.some((pageNum, i) => pageNum !== expectedPages[i])
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['sourceProvenance', 'evidencePages', index, 'pages'],
        message: 'Evidence page reference pages must match the PDF pages completely containing the quote',
      });
    }
  }
});
export const ReviewInputSchema = z.strictObject({
  source: SourceText, options: AnalyzeOptionsSchema.default({}), readByYouIds: z.array(Id).max(50000).default([]),
});
export const PatchInputSchema = z.strictObject({
  source: SourceText,
  reply: z.string().max(50000).refine(text => text.trim().length > 0, 'Paste the client reply first.'),
  options: AnalyzeOptionsSchema.default({}), replyAuthor: z.literal('client'),
  declareReplyContentOwner: z.boolean().default(false), readByYouIds: z.array(Id).max(50000).default([]),
}).refine(input => input.source.length + 1 + input.reply.length <= 50000, { path: ['reply'], message: 'The request plus line break and reply must stay within 50,000 characters.' });
export const FieldChangeSchema = z.strictObject({
  slot: Id, before: FieldSchema, after: FieldSchema, reason: z.string().min(1),
});
const ReplyQuestionMappingSchema = z.strictObject({
  slot: Id,
  questionRuleId: RuleId,
  diagnosticIds: z.array(Id).min(1),
});
const UnresolvedReplyMappingSchema = z.strictObject({
  slot: Id,
  diagnosticIds: z.array(Id).min(1),
  reason: z.enum(['ambiguous', 'conflict']),
});
export const ReplyMappingSchema = z.discriminatedUnion('status', [
  z.strictObject({
    status: z.literal('mapped'),
    confidence: z.enum(['exact', 'candidate', 'needs_choice', 'unmapped']).optional(),
    reason: z.string().min(1).optional(),
    mappings: z.array(ReplyQuestionMappingSchema).min(1),
    unresolved: z.array(UnresolvedReplyMappingSchema).min(1).optional(),
  }),
  z.strictObject({
    status: z.literal('ambiguous'),
    confidence: z.enum(['exact', 'candidate', 'needs_choice', 'unmapped']).optional(),
    reason: z.string().min(1).optional(),
    candidateSlots: z.array(Id).min(1),
    diagnosticIds: z.array(Id).min(1),
  }),
  z.strictObject({
    status: z.literal('unmapped'),
    confidence: z.enum(['exact', 'candidate', 'needs_choice', 'unmapped']).optional(),
    reason: z.string().min(1).optional(),
    diagnosticIds: z.array(Id),
  }),
]);

export const PatchResultSchema = z.strictObject({
  source: z.string().max(50000), brief: BriefSchema, added: z.array(Id), removed: z.array(Id), changed: z.array(Id),
  explanations: z.array(z.strictObject({ diagnosticId: Id, reason: z.string().min(1) })),
  beforeSettled: Count, afterSettled: Count, total: z.number().int().positive(),
  gate: z.enum(['READY', 'BLOCKED']), blockers: z.array(Id),
}).superRefine((p, ctx) => {
  const explained = new Set(p.explanations.map(e => e.diagnosticId));
  if ([...p.added, ...p.removed, ...p.changed].some(id => !explained.has(id)))
    ctx.addIssue({ code: 'custom', path: ['explanations'], message: 'Every diagnostic change needs an explanation' });
  if ((p.gate === 'READY') !== (p.blockers.length === 0))
    ctx.addIssue({ code: 'custom', path: ['gate'], message: 'Gate must agree with blocker list' });
  if (p.beforeSettled > p.total || p.afterSettled > p.total)
    ctx.addIssue({ code: 'custom', path: ['total'], message: 'Settled counts cannot exceed total' });
});
export const PatchOutputSchema = PatchResultSchema.safeExtend({
  analysis: AnalysisSchema, options: AnalyzeOptionsSchema, fieldChanges: z.array(FieldChangeSchema), replyMapping: ReplyMappingSchema,
}).superRefine((result, ctx) => {
  if (result.source !== result.analysis.source || result.gate !== result.analysis.gate || JSON.stringify(result.brief) !== JSON.stringify(result.analysis.brief) || JSON.stringify(result.blockers) !== JSON.stringify(result.analysis.blockers))
    ctx.addIssue({ code: 'custom', path: ['analysis'], message: 'Patch summary must agree with updated analysis' });
});

export const ExtractionResultSchema = z.strictObject({
  filename: z.string().min(1),
  format: ExtractionFormatSchema,
  method: ExtractionMethodSchema,
  text: SourceText,
  trust: ExtractionTrustSchema,
  humanReviewed: z.boolean(),
  metadata: z.strictObject({
    byteLength: Count,
    characterCount: z.number().int().positive().max(50000),
    bomStripped: z.boolean(),
    lineEndings: z.enum(['lf', 'crlf', 'cr', 'mixed', 'none']),
    pageCount: z.number().int().positive().max(100).optional(),
    pages: z.array(PdfPageSpanSchema).min(1).max(100).optional(),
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
  const { pages, pageCount } = result.metadata;
  if (result.format === 'pdf') {
    if (!pages) {
      ctx.addIssue({
        code: 'custom',
        path: ['metadata', 'pages'],
        message: 'PDF extraction results must include page metadata',
      });
    }
    if (pageCount === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['metadata', 'pageCount'],
        message: 'PDF extraction results must include pageCount',
      });
    }
    if (!pages) return;
  }
  if (result.format !== 'pdf' && (pages !== undefined || pageCount !== undefined)) {
    ctx.addIssue({
      code: 'custom',
      path: ['metadata', 'pages'],
      message: 'PDF page metadata is only valid for pdf extractions',
    });
    return;
  }
  if (!pages) return;
  validatePdfPageInvariants(pages, pageCount, result.text, ctx, ['metadata', 'pages'], ['metadata', 'pageCount']);
});

export type AnalyzeOptions = z.infer<typeof AnalyzeOptionsSchema>;
export type Analysis = z.infer<typeof AnalysisSchema>;
export type ReviewInput = z.infer<typeof ReviewInputSchema>;
export type PatchInput = z.infer<typeof PatchInputSchema>;
export type PatchOutput = z.infer<typeof PatchOutputSchema>;
export type FieldChange = z.infer<typeof FieldChangeSchema>;
export type ReplyMapping = z.infer<typeof ReplyMappingSchema>;

export type Diagnostic = z.infer<typeof DiagnosticSchema>;
export type Conflict = z.infer<typeof ConflictSchema>;
export type DecisionRecord = z.infer<typeof DecisionRecordSchema>;
export type Slot = z.infer<typeof SlotSchema>;
export type Pack = z.infer<typeof PackSchema>;
export type Brief = z.infer<typeof BriefSchema>;
export type Question = z.infer<typeof QuestionSchema>;
export type PatchResult = z.infer<typeof PatchResultSchema>;
export type JsonExport = z.infer<typeof JsonExportSchema>;
export type ExtractionFormat = z.infer<typeof ExtractionFormatSchema>;
export type SourceEligibility = z.infer<typeof SourceEligibilitySchema>;
export type SourceRole = z.infer<typeof SourceRoleSchema>;
export type SourceRecord = z.infer<typeof SourceRecordSchema>;
export type ExtractionResult = z.infer<typeof ExtractionResultSchema>;
export type PdfSourceMetadata = z.infer<typeof PdfSourceMetadataSchema>;
export type ExtractionProvenance = z.infer<typeof ExtractionProvenanceSchema>;
export type EvidencePageReference = z.infer<typeof EvidencePageReferenceSchema>;
export type PdfExportProvenance = z.infer<typeof PdfExportProvenanceSchema>;
