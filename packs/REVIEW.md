# Rule-pack review register

`website.json` and `general.json` are AI-drafted implementation packs, not human-validated linguistic research. Both have seven required decisions including Budget plus advisory Style. General currently recognises only the website deliverable and should not be described as a broad domain-independent recogniser.

Human reviewer: **not recorded / review outstanding**. No reviewer identity or sign-off is asserted. Schema/property/regression tests verify specific mechanisms, not semantic accuracy, recall or human approval.

The cleanup pass did not change either JSON pack or the engine/compiler/patch/question behavior. Human-review vocabulary, guards, dependencies, question ranking and edge cases before broad use. Proposed vocabulary/conflict improvements are not silently claimed as complete.

Current project status and executed test counts: ../README.md.

BR-305 content-owner phrase examples (with the owner declaration enabled):

| Variant | Matches | Does not match |
|---|---|---|
| I will provide | I will provide all text and photos | I will provide a budget |
| We will provide | We will provide content | We will provide a quote |
| I'll supply | I'll supply photos | I'll supply a schedule |
| I can provide | I can provide text | I can provide a budget |
| We'll send | We'll send photos | We'll send a quote |
