import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { EVAL_VERSION, loadRetrieval } from "./memory-evaluation-lib.mjs";
import {
  GEN_DATASET_ID,
  loadOriginalQueries,
  loadGeneralizationDataset,
  validateGeneralizationDataset,
  normalizeQuery,
  runGeneralizationEvaluation,
} from "./memory-evaluation-generalization-lib.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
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

const dataset = loadGeneralizationDataset(path.join(root, "memory-evaluation-generalization.json"), root);
const retrieval = loadRetrieval(root);
const originalQueries = new Set(loadOriginalQueries(root));

check("G-eval-version-unchanged", EVAL_VERSION === "2.3.1");
check("G-retrieval-version-present", !!retrieval.RETRIEVAL_VERSION);
check("G-dataset-id", dataset.datasetId === GEN_DATASET_ID);
check("G-size-100-150", dataset.samples.length >= 100 && dataset.samples.length <= 150, String(dataset.samples.length));

{
  const dev = dataset.samples.filter((s) => s.split === "development").length;
  const ho = dataset.samples.filter((s) => s.split === "holdout").length;
  check("G-holdout-ratio", ho / dataset.samples.length >= 0.25 && ho / dataset.samples.length <= 0.4, dev + "/" + ho);
}

{
  const map = {};
  let crossed = false;
  dataset.samples.forEach((s) => {
    if (map[s.templateId] && map[s.templateId] !== s.split) crossed = true;
    map[s.templateId] = s.split;
  });
  check("G-template-isolation", !crossed);
  check("G-templates-not-tiny", Object.keys(map).length >= 20, String(Object.keys(map).length));
}

{
  const overlap = dataset.samples.filter((s) => originalQueries.has(normalizeQuery(s.query)));
  check("G-no-v1-query-copy", overlap.length === 0, overlap.map((s) => s.query).join(" | "));
}

{
  const errors = validateGeneralizationDataset(dataset, { originalQueries: [...originalQueries] });
  check("G-validator-clean", errors.length === 0, errors.slice(0, 5).join("; "));
}

{
  const broken = JSON.parse(JSON.stringify(dataset));
  broken.samples[0].templateId = dataset.samples.find((s) => s.split !== broken.samples[0].split).templateId;
  const errors = validateGeneralizationDataset(broken, { originalQueries: [...originalQueries] });
  check("G-validator-catches-cross-split-template", errors.some((e) => /both splits|cross/i.test(e)));
}

{
  const scenarios = new Set(dataset.samples.map((s) => s.scenario));
  [
    "PROFILE",
    "TASK",
    "STATE",
    "EPISODIC",
    "EMPTY",
    "LIFECYCLE",
    "ENTITY",
    "MULTI_TURN",
    "AMBIGUOUS",
    "ROBUSTNESS",
  ].forEach((sc) => check("G-scenario-" + sc, scenarios.has(sc)));
}

{
  const facets = new Set(dataset.samples.map((s) => s.facet));
  ["paraphrase", "multi_turn", "entity_confusion", "time_condition", "missing_slot"].forEach((f) => {
    check("G-facet-" + f, facets.has(f));
  });
}

{
  const clarify = dataset.samples.filter((s) => s.expectedAction === "clarify");
  check(
    "G-clarify-is-empty-label",
    clarify.length >= 1 && clarify.every((s) => s.shouldReturnEmpty && s.expectedMemoryIds.length === 0)
  );
  const multi = dataset.samples.filter((s) => s.scenario === "MULTI_TURN");
  check("G-multiturn-has-dialogue-or-named", multi.every((s) => s.expectedAction === "clarify" || (s.dialogue && s.dialogue.length) || /家长会/.test(s.query)));
}

{
  const report = runGeneralizationEvaluation(dataset, retrieval);
  check("G-runs", !!report && report.metrics && report.metrics.all);
  check("G-recompute", report.metricsRecomputedFromRows === true);
  check("G-no-mutation", report.mutatedSamples.length === 0);
  check("G-has-extra-paraphrase", report.extra && report.extra.paraphrase && report.extra.paraphrase.samples > 0);
  check("G-has-diagnosis", report.diagnosis && Array.isArray(report.diagnosis.failures));
  check("G-rows-have-scenario", report.rows.every((r) => r.scenario && r.templateId && r.facet));
  check("G-core-metrics-shape", report.metrics.all.recallAt1 && "numer" in report.metrics.all.recallAt1);
  const holdoutRows = report.rows.filter((r) => r.split === "holdout");
  check("G-holdout-evaluated", holdoutRows.length === dataset.samples.filter((s) => s.split === "holdout").length);
}

{
  const v23 = path.join(root, "reports", "baselines", "memory-evaluation-report-v2.3.0.json");
  const v231 = path.join(root, "reports", "baselines", "memory-evaluation-report-v2.3.1.json");
  const v24 = path.join(root, "reports", "baselines", "memory-evaluation-report-retrieval-v2.4.0.json");
  check("G-baseline-v230", fs.existsSync(v23));
  check("G-baseline-v231", fs.existsSync(v231));
  check("G-baseline-v240", fs.existsSync(v24));
  const freeze = JSON.parse(fs.readFileSync(v24, "utf8"));
  check("G-v24-retrieval-tag", freeze.retrievalVersion === "2.4.0");
}

{
  const original = JSON.parse(fs.readFileSync(path.join(root, "memory-evaluation-dataset.json"), "utf8"));
  check("G-original-gold-untouched-id", original.datasetId === "memory-eval-v1");
  check("G-original-gold-size", original.samples.length === 140);
}

{
  const freezePath = path.join(root, "reports", "baselines", "v2.4.0-freeze.json");
  check("G-freeze-manifest", fs.existsSync(freezePath));
  if (fs.existsSync(freezePath)) {
    const freeze = JSON.parse(fs.readFileSync(freezePath, "utf8"));
    const files = freeze.files || {};
    let ok = true;
    Object.keys(files).forEach((rel) => {
      if (rel === "js/memory-retrieval.js") return;
      const buf = fs.readFileSync(path.join(root, rel));
      const hash = crypto.createHash("sha256").update(buf).digest("hex");
      if (hash !== files[rel]) ok = false;
    });
    check("G-freeze-checksums", ok);
  }
}

console.log("\n" + passed + " passed, " + failed + " failed");
if (failed) {
  console.log("Failed: " + failures.join(", "));
  process.exit(1);
}
