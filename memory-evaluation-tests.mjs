import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  EVAL_VERSION,
  REQUIRED_SAMPLE_FIELDS,
  validateDataset,
  loadDataset,
  loadRetrieval,
  evaluateSample,
  runEvaluation,
  aggregateFromRows,
  metricsEqual,
  classifySample,
  expectedInTopK,
  ratio,
  average,
  comparablePayload,
  cloneJson,
  snapshot,
} from "./memory-evaluation-lib.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const datasetPath = path.join(root, "memory-evaluation-dataset.json");

let passed = 0;
let failed = 0;
const failures = [];

function check(name, cond, extra) {
  if (cond) {
    passed += 1;
    console.log("ok  " + name);
  } else {
    failed += 1;
    failures.push(name);
    console.log("FAIL  " + name + (extra ? " :: " + extra : ""));
  }
}

const retrieval = loadRetrieval(root);

function toySample(overrides) {
  return Object.assign(
    {
      id: "toy-1",
      split: "development",
      category: "PROFILE",
      query: "我平时喜欢喝什么咖啡？",
      memories: [
        {
          id: "p_americano",
          memoryType: "PROFILE",
          memoryStatus: "ACTIVE",
          type: "profile",
          subject: "user",
          predicate: "prefers",
          object: "美式",
          objectValue: "美式",
          content: "我喜欢喝美式",
          tags: [],
          timestamp: "2026-03-01T08:00:00.000Z",
          writeOrder: 1,
        },
        {
          id: "p_deleted",
          memoryType: "PROFILE",
          memoryStatus: "DELETED",
          deleted: true,
          type: "general",
          content: "",
          object: "",
        },
      ],
      expectedMemoryIds: ["p_americano"],
      shouldReturnEmpty: false,
      expectedTypes: ["PROFILE"],
      expectedCurrentState: "n/a",
      forbiddenMemoryIds: ["p_deleted"],
      notes: "unit fixture",
    },
    overrides
  );
}

{
  check("E-ratio-na-when-zero-denom", ratio(0, 0).display === "N/A" && ratio(0, 0).value === null);
  check("E-ratio-not-fake-100", ratio(0, 0).display !== "100.0%" && ratio(0, 0).display !== "0%");
  check("E-average-na-when-zero-denom", average(0, 0).display === "N/A" && average(0, 0).value === null);
  check("E-ratio-computes", ratio(1, 2).value === 0.5 && ratio(1, 2).numer === 1 && ratio(1, 2).denom === 2);
}

{
  const emptyDs = {
    version: "test",
    samples: [
      toySample({
        id: "empty-only",
        category: "EMPTY",
        query: "今天天气怎么样？",
        expectedMemoryIds: [],
        shouldReturnEmpty: true,
        expectedTypes: [],
        forbiddenMemoryIds: [],
      }),
    ],
  };
  const report = runEvaluation(emptyDs, retrieval);
  check(
    "E-recall-na-when-no-relevant-samples",
    report.metrics.all.recallAt1.display === "N/A" &&
      report.metrics.all.recallAt3.display === "N/A" &&
      report.metrics.all.mrr.display === "N/A",
    JSON.stringify(report.metrics.all.recallAt1)
  );
  check(
    "E-forbidden-na-when-no-forbidden-ids",
    report.metrics.all.forbiddenRecallRate.display === "N/A",
    JSON.stringify(report.metrics.all.forbiddenRecallRate)
  );
}

{
  const ds = {
    version: "test",
    samples: [
      toySample(),
      toySample({
        id: "toy-miss",
        query: "火星植物需要浇多少水？",
        expectedMemoryIds: ["p_americano"],
        notes: "forced miss fixture",
      }),
    ],
  };
  const report = runEvaluation(ds, retrieval);
  const miss = report.failures.find((f) => f.id === "toy-miss");
  check("E-classifies-miss-or-empty", miss && miss.errorTypes.length >= 1 && (miss.errorTypes.includes("MISS") || miss.errorTypes.includes("EMPTY_ERROR")));
  check("E-failure-has-query-and-ids", miss && miss.query && Array.isArray(miss.expectedMemoryIds) && Array.isArray(miss.actualMemoryIds));
}

{
  const sample = toySample();
  const memoriesSnap = snapshot(sample.memories);
  const row = evaluateSample(sample, retrieval);
  check("E-sample-does-not-mutate-input-array", snapshot(sample.memories) === memoriesSnap);
  check("E-row-not-mutated-flag", row.mutated === false);
}

{
  const ls = {};
  const original = globalThis.localStorage;
  globalThis.localStorage = {
    getItem(k) {
      return ls[k] ?? null;
    },
    setItem(k, v) {
      ls[k] = String(v);
    },
  };
  ls["memory-hook-v16"] = '[{"secret":true}]';
  const before = JSON.stringify(ls);
  runEvaluation({ version: "t", samples: [toySample()] }, retrieval);
  check("E-does-not-write-localStorage", JSON.stringify(ls) === before);
  globalThis.localStorage = original;
}

{
  const ds = { version: "t", samples: [toySample()] };
  const a = comparablePayload(runEvaluation(ds, retrieval));
  const b = comparablePayload(runEvaluation(ds, retrieval));
  check("E-repeat-run-deterministic", JSON.stringify(a) === JSON.stringify(b));
}

{
  check(
    "E-invalid-dataset-caught",
    validateDataset({ version: "x", samples: [{ id: "bad" }] }).length > 0
  );
  const dup = toySample();
  const errors = validateDataset({
    version: "x",
    samples: [dup, Object.assign(cloneJson(dup), { id: "toy-1", query: "另一个问题" })],
  });
  check("E-duplicate-id-caught", errors.some((e) => /duplicate id/.test(e)));
}

{
  const gold = loadDataset(datasetPath);
  const ids = gold.samples.map((s) => s.id);
  const splits = { development: 0, holdout: 0 };
  const cats = {};
  let fieldsOk = true;
  gold.samples.forEach((s) => {
    splits[s.split] += 1;
    cats[s.category] = (cats[s.category] || 0) + 1;
    REQUIRED_SAMPLE_FIELDS.forEach((f) => {
      if (s[f] === undefined) fieldsOk = false;
    });
  });
  check("E-gold-size-100-150", gold.samples.length >= 100 && gold.samples.length <= 150, String(gold.samples.length));
  check("E-gold-has-both-splits", splits.development > 0 && splits.holdout > 0, JSON.stringify(splits));
  check("E-holdout-not-tiny", splits.holdout >= 20, JSON.stringify(splits));
  check("E-gold-unique-ids", new Set(ids).size === ids.length);
  check("E-gold-fields-complete", fieldsOk);
  check(
    "E-gold-covers-categories",
    ["PROFILE", "TASK", "STATE", "EPISODIC", "EMPTY", "LIFECYCLE", "LEGACY"].every((c) => cats[c] > 0),
    JSON.stringify(cats)
  );
  check("E-eval-version", EVAL_VERSION === "2.3.1");
}

{
  let fetchCalled = false;
  const prevFetch = globalThis.fetch;
  globalThis.fetch = function () {
    fetchCalled = true;
    throw new Error("network should not be used");
  };
  runEvaluation({ version: "t", samples: [toySample()] }, retrieval);
  check("E-no-network-fetch", fetchCalled === false);
  globalThis.fetch = prevFetch;
}

{
  const gold = loadDataset(datasetPath);
  const report = runEvaluation(gold, retrieval);
  check("E-gold-runs-without-throw", report.counts.total === gold.samples.length);
  check("E-gold-no-mutation", report.mutatedSamples.length === 0, report.mutatedSamples.join(","));
  check("E-metrics-have-denominators", report.metrics.all.recallAt1.denom >= 0 && report.metrics.holdout.samples === gold.samples.filter((s) => s.split === "holdout").length);
  check("E-failures-traceable", report.failures.every((f) => f.id && f.query && Array.isArray(f.expectedMemoryIds)));
  check("E-gold-rows-recompute-metrics", report.metricsRecomputedFromRows && metricsEqual(report.metrics, aggregateFromRows(report.rows)));
  check(
    "E-error-tags-are-multilabel",
    report.metrics.all.errorTagTotal >= report.metrics.all.uniqueFailures &&
      report.audit.errorAccounting.primaryErrorSum === report.metrics.all.uniqueFailures,
    JSON.stringify(report.audit.errorAccounting)
  );
  check(
    "E-dev-holdout-counts-sum-to-all",
    report.metrics.development.samples + report.metrics.holdout.samples === report.metrics.all.samples
  );
}

function stubRetrieval(results) {
  return {
    RETRIEVAL_VERSION: "stub",
    retrieveMemories(_query, memories) {
      const before = JSON.stringify(memories);
      const out = {
        query: _query,
        results: (results || []).map((r) => Object.assign({}, r)),
        emptyReason: results && results.length ? null : "no-confident-match",
        retrievalVersion: "stub",
      };
      if (JSON.stringify(memories) !== before) throw new Error("stub mutated memories");
      return out;
    },
  };
}

function fixtureMem(id, extra) {
  extra = extra || {};
  return Object.assign(
    {
      id,
      memoryType: extra.memoryType || "PROFILE",
      memoryStatus: extra.memoryStatus || "ACTIVE",
      type: extra.type || "profile",
      object: extra.object || id,
      objectValue: extra.object || id,
      content: extra.content || id,
      isCurrent: extra.isCurrent === true,
      deleted: extra.deleted === true,
    },
    extra
  );
}

function fixtureSample(overrides) {
  const memories = [
    fixtureMem("a", { object: "美式" }),
    fixtureMem("b", { object: "拿铁" }),
    fixtureMem("c", { memoryType: "TASK", type: "task", object: "周会" }),
    fixtureMem("dead", { memoryStatus: "DELETED", deleted: true, content: "", object: "" }),
  ];
  return Object.assign(
    {
      id: "fx",
      split: "development",
      category: "PROFILE",
      query: "q",
      memories,
      expectedMemoryIds: ["a"],
      shouldReturnEmpty: false,
      expectedTypes: ["PROFILE"],
      expectedCurrentState: "n/a",
      forbiddenMemoryIds: ["dead"],
      notes: "boundary",
    },
    overrides
  );
}

{
  const sample = fixtureSample({
    shouldReturnEmpty: true,
    expectedMemoryIds: [],
    expectedTypes: [],
    query: "天气",
  });
  const row = evaluateSample(sample, stubRetrieval([]));
  check("B-should-empty-and-is-empty", row.passed && row.actualEmpty && row.errorTypes.length === 0);
}

{
  const sample = fixtureSample({
    shouldReturnEmpty: true,
    expectedMemoryIds: [],
    expectedTypes: [],
    query: "天气",
  });
  const row = evaluateSample(sample, stubRetrieval([{ memoryId: "b", memoryType: "PROFILE", isCurrent: false }]));
  check(
    "B-should-empty-got-unrelated",
    !row.passed && row.errorTypes.includes("EMPTY_ERROR") && row.errorTypes.includes("FALSE_POSITIVE"),
    JSON.stringify(row.errorTypes)
  );
}

{
  const sample = fixtureSample();
  const row = evaluateSample(sample, stubRetrieval([]));
  check(
    "B-should-nonempty-got-empty",
    !row.passed && row.errorTypes.includes("EMPTY_ERROR") && row.errorTypes.includes("MISS") && row.actualEmpty
  );
}

{
  const sample = fixtureSample();
  const row = evaluateSample(sample, stubRetrieval([{ memoryId: "a", memoryType: "PROFILE", isCurrent: false }]));
  check("B-correct-rank-1", row.passed && row.firstRelevantRank === 1 && !row.actualEmpty);
  const report = runEvaluation({ version: "t", samples: [sample] }, stubRetrieval([{ memoryId: "a", memoryType: "PROFILE", isCurrent: false }]));
  check("B-recall1-hit", report.metrics.all.recallAt1.numer === 1 && report.metrics.all.recallAt1.denom === 1);
}

{
  const sample = fixtureSample();
  const results = [
    { memoryId: "b", memoryType: "PROFILE", isCurrent: false },
    { memoryId: "a", memoryType: "PROFILE", isCurrent: false },
  ];
  const row = evaluateSample(sample, stubRetrieval(results));
  const report = runEvaluation({ version: "t", samples: [sample] }, stubRetrieval(results));
  check("B-correct-rank-2-recall1-miss", report.metrics.all.recallAt1.numer === 0);
  check("B-correct-rank-2-recall3-hit", report.metrics.all.recallAt3.numer === 1);
  check("B-correct-rank-2-mrr-half", Math.abs(report.metrics.all.mrr.value - 0.5) < 1e-9);
  check("B-rank-2-is-ranking-error", row.errorTypes.includes("RANKING") && !row.errorTypes.includes("MISS"));
}

{
  const sample = fixtureSample({ expectedMemoryIds: ["a", "b"] });
  const results = [
    { memoryId: "a", memoryType: "PROFILE", isCurrent: false },
    { memoryId: "b", memoryType: "PROFILE", isCurrent: false },
  ];
  const report = runEvaluation({ version: "t", samples: [sample] }, stubRetrieval(results));
  check(
    "B-multiple-expected-all-in-top3",
    report.metrics.all.recallAt1.numer === 1 &&
      report.metrics.all.recallAt3.numer === 1 &&
      Math.abs(report.metrics.all.mrr.value - 1) < 1e-9
  );
}

{
  const sample = fixtureSample({ expectedMemoryIds: ["a", "b"] });
  const results = [{ memoryId: "a", memoryType: "PROFILE", isCurrent: false }];
  const report = runEvaluation({ version: "t", samples: [sample] }, stubRetrieval(results));
  check(
    "B-partial-hit-splits-recall3-and-empty-nonempty",
    report.metrics.all.recallAt3.numer === 0 &&
      report.metrics.all.emptyResultAccuracy.shouldNotBeEmpty.numer === 1 &&
      report.metrics.all.recallAt1.numer === 1,
    JSON.stringify(report.metrics.all)
  );
}

{
  const sample = fixtureSample({
    expectedMemoryIds: ["a"],
    forbiddenMemoryIds: ["dead"],
  });
  const results = [
    { memoryId: "a", memoryType: "PROFILE", isCurrent: false },
    { memoryId: "dead", memoryType: "PROFILE", isCurrent: false },
  ];
  const row = evaluateSample(sample, stubRetrieval(results));
  check(
    "B-forbidden-lifecycle-leak",
    !row.passed &&
      row.leakedForbiddenIds.includes("dead") &&
      row.errorTypes.includes("LIFECYCLE_ERROR") &&
      row.errorTypes.includes("FALSE_POSITIVE"),
    JSON.stringify(row.errorTypes)
  );
}

{
  const sample = fixtureSample({
    expectedMemoryIds: ["a"],
    forbiddenMemoryIds: ["b"],
  });
  const results = [
    { memoryId: "a", memoryType: "PROFILE", isCurrent: false },
    { memoryId: "b", memoryType: "PROFILE", isCurrent: false },
  ];
  const row = evaluateSample(sample, stubRetrieval(results));
  const report = runEvaluation({ version: "t", samples: [sample] }, stubRetrieval(results));
  check("B-forbidden-active-still-fails", !row.passed && row.errorTypes.includes("FALSE_POSITIVE"));
  check(
    "B-forbidden-unit-is-sample",
    report.metrics.all.forbiddenRecallRate.numer === 1 &&
      report.metrics.all.forbiddenRecallRate.denom === 1 &&
      report.metrics.all.forbiddenRecordRecallRate.numer === 1 &&
      report.metrics.all.forbiddenRecordRecallRate.denom === 1
  );
}

{
  const sample = fixtureSample();
  const row = evaluateSample(sample, stubRetrieval([]));
  check("B-multiple-error-types-on-one-sample", row.errorTypes.includes("EMPTY_ERROR") && row.errorTypes.includes("MISS") && row.errorTypes.length >= 2);
}

{
  const classified = classifySample(
    fixtureSample({ expectedMemoryIds: ["a"], shouldReturnEmpty: false }),
    [],
    [],
    new Set(["a", "b", "c", "dead"])
  );
  check("B-classify-without-retriever", classified.errorTypes.includes("MISS") && classified.errorTypes.includes("EMPTY_ERROR"));
}

{
  const emptyRun = runEvaluation({ version: "t", samples: [] }, stubRetrieval([]));
  check(
    "B-empty-dataset-metrics-na",
    emptyRun.metrics.all.recallAt1.display === "N/A" &&
      emptyRun.metrics.all.mrr.display === "N/A" &&
      emptyRun.metrics.all.forbiddenRecallRate.display === "N/A" &&
      emptyRun.metrics.all.samples === 0
  );
  const emptyErrors = validateDataset({ version: "t", samples: [] });
  check("B-empty-gold-rejected-by-validator", emptyErrors.some((e) => /non-empty/.test(e)));
  const incomplete = validateDataset({ version: "t", samples: [{ id: "x", query: "q" }] });
  check("B-incomplete-gold-fields", incomplete.length >= REQUIRED_SAMPLE_FIELDS.length - 2);
}

{
  const dev = fixtureSample({ id: "dev-x", split: "development", expectedMemoryIds: ["a"] });
  const hold = fixtureSample({ id: "hold-x", split: "holdout", expectedMemoryIds: ["a"] });
  const report = runEvaluation(
    { version: "t", samples: [dev, hold] },
    stubRetrieval([{ memoryId: "a", memoryType: "PROFILE", isCurrent: false }])
  );
  check(
    "B-splits-independent",
    report.metrics.development.samples === 1 &&
      report.metrics.holdout.samples === 1 &&
      report.metrics.development.recallAt1.denom === 1 &&
      report.metrics.holdout.recallAt1.denom === 1 &&
      report.metrics.all.recallAt1.denom === 2
  );
}

{
  check("B-expected-in-topk-caps-at-k", expectedInTopK(["a", "b", "c", "d"], ["a", "b", "c", "x"], 3) === true);
  check("B-expected-in-topk-miss", expectedInTopK(["a", "b"], ["a"], 3) === false);
}

{
  const v23 = path.join(root, "reports", "baselines", "memory-evaluation-report-v2.3.0.json");
  check("B-v23-baseline-preserved", fs.existsSync(v23));
}

console.log("\n" + passed + " passed, " + failed + " failed");
if (failed) {
  console.log("Failed: " + failures.join(", "));
  process.exit(1);
}
