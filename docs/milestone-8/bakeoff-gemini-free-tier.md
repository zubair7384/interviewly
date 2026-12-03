# Model bake-off, 2026-12-04

Run from: development Mac in Pakistan over a mobile hotspot, Gemini free tier. Sample size per task: answers 10, classify 40 holdout rows, resumes 20.

## gemini / gemini-3.5-flash-lite

**Answers (10)**: format correct 100%; first token p50 2678 ms, p95 6003 ms; full answer p50 3091 ms; median 75 words; uses profile facts 60%; errors 0.

**Question detection on the holdout (40)**: rules alone 80% recall, 13% false triggers; rules plus this classifier 92% recall, 13% false triggers; 11 classifier calls, p50 2065 ms; errors 1.

**Resume summaries (20)**: 16 of 20 fully correct; valid JSON 16; per field: name 80%, companies 80%, roles 80%, skills 80%, institution 80%, numbers 80%.

Problems:
- R05: gemini 503: HTTP 503 from the provider, message "This model is curre…" (cut off by the harness); no answer
- R06: gemini 503: HTTP 503 from the provider, message "This model is curre…" (cut off by the harness); no answer
- R08: gemini: fetch failed (network error on the mobile hotspot, no answer)
- R11: gemini 503: HTTP 503 from the provider, message "This model is curre…" (cut off by the harness); no answer


All four problems are provider or network errors, not wrong extractions: every resume that got an answer was fully correct (16 of 16). In the product, the router moves to the next route on such errors.
