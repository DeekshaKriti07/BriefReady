# Consented evaluation corpus — not supplied

Current actual index (`index.json`): **0 items**. The three user-provided golden examples live in tests as requirements; they have not been silently relabelled as an evaluation corpus. Generated fast-check data and synthetic negative controls are test code, not client quotes, interviews, team research, or held-out samples.

## Needed from the user/team

Supply at least 10 well-specified requests per pack, with permission to use them. Each deletable clause must support exactly one labelled decision. Mark the pack, original unmodified text, consent, dev/held-out split, clause positions and supported slot, and expected confirmed/unclear/missing annotations. Identify the content-owner declaration and reference date where applicable. Preserve UTF-16 offsets (not code-point counts). Do not include confidential material without consent.

Do not tune on held-out requests. Do not generate extra corpus items to meet the count. A labelled held-out set is also needed for a false-Confirmed denominator. Data review/evaluation cannot be replaced by a passing schema or by exact quotes alone.

## Baseline status

- Website: 0 supplied evaluation items; target at least 10 well-specified requests.
- General: 0 supplied evaluation items; target at least 10 well-specified requests.
- Reviewed consent: 0. Dev split: 0. Held-out split: 0.
- False-Confirmed rate: [TO COLLECT], not 0%.
- Corpus deletion recall/precision/collateral changes: [TO COLLECT].
- Patch-loop samples: [TO COLLECT] (M3; no corpus/team-written evaluation samples created).

`pnpm test:corpus` inventories the current index, writes `evidence/m2-corpus-status.json`, and **exits 1**. It is an explicit missing-data merge gate, not a completed semantic evaluator. Adding data does not silently approve it: consent/annotations must be reviewed and the actual evaluation implemented/run before this gate can pass.

## Property coverage is separate

The seeded generated deletion properties run 120 trials per pack, with seven website and five general isolated supporting clauses. They verify the mechanism and compare semantic field values/status, not evidence IDs (which must shift when earlier source text is deleted). These are not 120 corpus requests, are not necessarily distinct, and do not establish real-world recall or precision. No corpus baseline is claimed from them.
