# Memory Hook V2.7.0-alpha.1 implementation report

Base: main 081d1a067e815b16a791e922d7d00cb68bd59d1a. Branch: feature/v2.7-llm.

## Audit and test results

- V2.6 baseline before modifications: 245/245 passing (44 regression, 49 policy, 57 retrieval, 52 evaluation, 43 generalization).
- Same suites after modifications: 245/245 passing. Existing frozen dataset and reports were not modified.
- New V2.7 Node tests: 33/33 passing. Provider tests mock the HTTP transport; no model quality inferred.
- Static Capacitor export: passed.
- Local HTTP check: homepage 200; unconfigured model endpoint 503; .env inaccessible (404).
- New synthetic E2E dataset: 200 cases, 140 development and 60 template-disjoint heldout. Rule workflow baseline: development 70/140 (50.0%), heldout 33/60 (55.0%). These are task-level checks on the new dataset, not V2.6 Recall@1 and not comparable to old Recall.
- Live DeepSeek evaluation: **NOT RUN** (no DEEPSEEK_API_KEY in environment). No cost, latency or model performance metrics measured.
- Real browser/mobile interaction and Vercel deployment acceptance not completed.

## Implemented
- Provider, server endpoint, separate access token, request guard, shared strict JSON validation.
- Candidate adapter and existing Write Policy executor integration, batch rejection, explicit preview confirmation, context expiration, session replay guard.
- Structured retrieval, candidate choices, explicit supplement, evidence-only answers and fallback UI.
- New independent-of-old-dataset synthetic cases, report outputs and live-run command.

## Scope decisions
This is an alpha, not the full V2.7 release. For safety all model writes require confirmation. The model is not used to generate unverified free-form answers. Unsupported mixed intents require a split turn. Query understanding relies on model aliases and structured lexical matching; no embeddings. Relative dates are supported for limited explicit expressions; ambiguous dates may remain text or prompt clarification. Confirmation context and idempotency are in-memory only. No native backend integration, distributed rate limit or user tenancy. Real API validation and independently authored blind test are required before declaring release metrics.

Use a separate random MEMORY_HOOK_ACCESS_TOKEN, not the provider key, and configure deployment protection/shared quotas before making the endpoint public.
