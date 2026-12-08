# Adaptive Data for BriefReady regression testing

**Status: Adaption evaluation pending.** This branch prepares a synthetic upload and a review gate. No file was sent, job launched, credits spent, or Adaption output received. There are zero human-reviewed Adaption examples. BriefReady's runtime remains deterministic and independent of Adaption.

The goal is to find variations that exercise BriefReady's handling of evidence, uncertainty, conflicts, and replies. The tests use `analyze(source, options)` and `applyPatch` with fixed options per seed. For a case that depends on a known date, put an explicit ISO reference date in the local fixture. The General and Website packs support up to 50,000 UTF-16 code units, including the newline and reply for a patch. Confirmed, Unclear, and Missing diagnostics use `ok`, `warning`, and `error`. Missing diagnostics have no quote. An unresolved field has value `To be confirmed` with no evidence IDs. Conflicts retain competing quotes and must leave the decision unresolved until reviewed.

## Review the upload and estimate

The only proposed upload is [seeds.csv](../tests/fixtures/adaption/seeds.csv). It contains 27 original fictional requests, their stable seed IDs, and optional fictional replies. Expected outcomes, review notes, original client data, browser storage, and repository data stay local. The test suite verifies the CSV exactly matches the synthetic source fields in the local seed metadata.

After approving this specific upload:

1. Sign in at [Adaption](https://adaptionlabs.ai/app) and create an **Adaptive Data** dataset from the local CSV. The app workflow needs no API key.
2. Map `seed_id`, `request`, and `reply` as **Context**. Choose **I don't have prompt**, then **Write universal prompt**. Choose **I don't have a completion column** to generate the candidate as a completion.
3. Paste the universal prompt below. Disable **Prompt Rephrasing** and **Metadata Injection** to preserve the prompt. Skip unrelated recipes and expansion.
4. Open **Summary**. Record the displayed exact credit estimate and configured row count. Stop before launching and obtain approval for the estimate. If there is no estimate, stop.
5. After approval and completion, inspect **View** with the source and generated completion together. Use the dataset's download option if available, or transcribe only the relevant rows from **View**. Record the actual dataset, run, or export identifier if visible. Associate the output with the original source-side ID and exact text. Do not match by row position or trust a generated ID on its own. If the run or export loses the source-side context, leave lineage unverified. If necessary, redo only individually approved single-seed batches and keep a local batch-to-seed mapping.

These steps use documented context mapping and universal prompts to generate a missing completion. They do not assume a paraphrase-specific recipe, retention guarantee, or zero cost.

- [Adaptive Data app walkthrough](https://docs.adaptionlabs.ai/runbooks/adaptive-data-app-walkthrough/)
- [Column mapping](https://docs.adaptionlabs.ai/adaptive-data/select-columns/)
- [Recipe settings and estimates](https://docs.adaptionlabs.ai/adaptive-data/configure-adaptive-data/)
- [Official API and SDK announcement](https://adaptionlabs.ai/blog/adaptive-data-api-and-python-sdk)

### Universal prompt

> Generate one natural wording variation of the synthetic client request in context. Return a JSON object with keys seed_id, request, and reply. Copy seed_id exactly. When the input reply is empty, return an empty reply. Otherwise paraphrase the reply separately and keep its original relationship to the request. Preserve explicit numbers, dates, currencies, constraints, negations, exclusions, and competing claims. Keep missing requirements missing. Keep vague wording vague. Do not resolve contradictions, assert new facts, or turn proposals into commitments. Return only the JSON object. This completion is a candidate for human review.

## Import, review, and promote

Keep raw exports outside Git and treat their text as data. After inspecting metadata, manually copy only the fields below into individual JSON records in the ignored [candidate inbox](../tests/fixtures/adaption/candidates/). Use the exact original input from the source side of View or a verified export. Omit absent replies instead of recording empty strings.

| Field | What to record |
| --- | --- |
| `candidateId`, `seedId` | A unique local candidate ID and verified original seed ID |
| `originalSource`, `originalReply` | Exact synthetic seed wording. Reply is optional. |
| `source`, `reply` | Candidate's exact wording. Reply is optional and must preserve the seed's reply presence. |
| `origin`, `runOrExportId` | `adaption` only for actual Adaption output. Include the run or export ID only when available. |
| `options` | Copy the original seed's fixed options. |
| `status`, `reviewRationale` | Start at `pending`. Record the reason for leaving it pending, rejecting it, or accepting it. |
| `expected`, `expectationsProvenance` | Independent labels and a short note on how the reviewer derived them. Required for acceptance. |
| `reviewer`, `reviewDate` | Optional actual reviewer identity and ISO date, when provided. |

A human should compare the candidate with its seed before running the engine. Reject added facts, changed amounts or dates, weakened negation, or resolved contradictions. Leave ambiguous cases pending. Check supported decisions from the wording and the rule-pack contract. Set `expected.settledQuotes` to a slot-to-exact-candidate-quote map and `expected.unresolved` and `expected.conflicts` to slot arrays. `expected.unclearSlots` is optional. If there is a reply, set `expected.reply` to an object with a mapping `status` and the slots that must remain `unresolved` after applying it. Do not copy seed quote offsets. The tests compare the engine's offsets to the candidate's exact source.

Only copy genuinely human-accepted records into [reviewed-requests.json](../tests/fixtures/adaption/reviewed-requests.json). The Vitest intake schema rejects pending or rejected rows, unknown seed lineage, identical repeats of original inputs, incompatible options, and invalid evidence expectations. The regression tests check exact quotes and line positions, settled and unresolved decisions, absence of automatic conflict winners, reply mapping, and deterministic reruns per input. They do not compare whole analyses between paraphrases.

## Exploratory seeds

Five seeds are kept in the upload and runbook but excluded from the supported regression totals. The two findings from the initial run retain their intended labels in the metadata. Each can become a separate rule-improvement issue and should not be called held out if used for tuning.

| Seed | What remains exploratory |
| --- | --- |
| BR-S05 | Broad style detection. The first run produced no style warning for “polished”. |
| BR-S17 | General deliverable classification. The first run emitted a deliverable conflict for one planning-tool request. |
| BR-S25 | Resolving an ordinal reply such as “the second one” from a previously sent question. |
| BR-S26 | Identifying temporal revocation of a prior page count. |
| BR-S27 | Representing excluded features as structured scope decisions. |

## Verify locally

Run `pnpm verify` from the repo root. It includes lint, typechecking, Vitest, the judging build, and the existing cleanup and static security checks. The focused command is `pnpm exec vitest run tests/unit/adaption-requests.test.ts`.

Report original synthetic seed results separately from actual generated and human-accepted results. With no accepted candidates the suite records a skip and the evaluation remains pending. These synthetic examples do not establish field accuracy on real client data or improvement over a measured baseline.

### Preparation run

On the branch based on `5ca4e7a`, the focused run executed 22 supported seeds and passed 72 checks: 22 evidence-location checks, 22 determinism checks, 22 decision/conflict checks, three reply checks, and three fixture-intake checks. It skipped five exploratory seeds and one pending Adaption evaluation. The full suite passed 456 tests across 50 files with the same six skips. TypeScript, lint, the judging build, cleanup, and static security checks passed. The local pnpm launcher tried to reconcile reused dependencies, so the checks ran through the already-installed executables without installing packages. No Playwright run was needed for these test-only changes.
