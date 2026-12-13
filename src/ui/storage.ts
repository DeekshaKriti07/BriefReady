import { z } from 'zod';
import {
  AnalysisSchema,
  AnalyzeOptionsSchema,
  DecisionRecordSchema,
  ExtractionProvenanceSchema,
  PatchOutputSchema,
  SourceRecordSchema,
  type Analysis,
  type AnalyzeOptions,
  type DecisionRecord,
  type ExtractionProvenance,
  type SourceRecord,
} from '../contract/schemas';
import type { SessionRevision } from '../history/session-history';

export const STORAGE_KEY = 'briefready:session:v1';

const SessionRevisionSchema = z.strictObject({
  version: z.number().int().positive(),
  kind: z.enum(['analysis', 'reply', 'decision']),
  analysis: AnalysisSchema,
  patch: PatchOutputSchema.optional(),
  decisionRecordId: z.string().min(1).optional(),
});

const PersistedSessionSchema = z.strictObject({
  version: z.literal(1),
  sourceText: z.string(),
  stale: z.boolean().optional(),
  provenance: ExtractionProvenanceSchema.optional(),
  options: AnalyzeOptionsSchema,
  baseAnalysis: AnalysisSchema.optional(),
  analysis: AnalysisSchema.optional(),
  decisionHistory: z.array(DecisionRecordSchema),
  sessionHistory: z.array(SessionRevisionSchema),
  transitionIndex: z.number().int().nonnegative(),
  acceptedSources: z.array(SourceRecordSchema),
  onboardingDismissed: z.boolean(),
  isDemo: z.boolean(),
});

export interface PersistedSession {
  version: 1;
  sourceText: string;
  stale?: boolean;
  provenance?: ExtractionProvenance;
  options: AnalyzeOptions;
  baseAnalysis?: Analysis;
  analysis?: Analysis;
  decisionHistory: DecisionRecord[];
  sessionHistory: SessionRevision[];
  transitionIndex: number;
  acceptedSources: SourceRecord[];
  onboardingDismissed: boolean;
  isDemo: boolean;
}

export function loadSavedSession(): PersistedSession | undefined {
  try {
    if (typeof localStorage === 'undefined') return undefined;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return undefined;
    const parsed = PersistedSessionSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      localStorage.removeItem(STORAGE_KEY);
      return undefined;
    }
    return parsed.data;
  } catch {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore storage removal failure */
    }
    return undefined;
  }
}

export function saveSession(state: PersistedSession): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* ignore quota/private-mode storage failure */
  }
}

export function clearSavedSession(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
