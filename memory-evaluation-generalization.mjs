#!/usr/bin/env node
/**
 * Memory Hook generalization evaluation runner
 *
 * npm run evaluate:generalization
 * Does not overwrite V2.3.x / V2.4.0 original-gold reports or V2.5.0 gen baselines.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  EVAL_VERSION,
  loadRetrieval,
  loadGeneralizationDataset,
  runGeneralizationEvaluation,
  renderGeneralizationMarkdown,
} from "./memory-evaluation-generalization-lib.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const datasetPath = path.join(root, "memory-evaluation-generalization.json");
const reportDir = path.join(root, "reports");
const baselineDir = path.join(reportDir, "baselines");
const jsonPath = path.join(reportDir, "memory-evaluation-generalization-report.json");
const mdPath = path.join(reportDir, "memory-evaluation-generalization-report.md");
const diagnosisPath = path.join(reportDir, "memory-evaluation-generalization-diagnosis.md");
const freezeJson = path.join(baselineDir, "memory-evaluation-report-retrieval-v2.4.0.json");

function readJson(file) {
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (_err) {
    return null;
  }
}

const dataset = loadGeneralizationDataset(datasetPath, root);
const retrieval = loadRetrieval(root);
if (!retrieval.RETRIEVAL_VERSION) {
  console.error("MemoryHookRetrieval missing RETRIEVAL_VERSION");
  process.exit(1);
}

const freeze = readJson(freezeJson);
const report = runGeneralizationEvaluation(dataset, retrieval, {
  previousReport: null,
});
report.v24Freeze = {
  present: !!freeze,
  note: freeze
    ? "对比对象是冻结的 V2.4.0 闭集报告，不是同一批样本的前后分数。"
    : "无 V2.4.0 冻结报告",
  retrievalVersion: freeze && freeze.retrievalVersion,
  recallAt1: freeze && freeze.metrics && freeze.metrics.all && freeze.metrics.all.recallAt1,
};

if (report.mutatedSamples.length) {
  console.error("Evaluation mutated memories for:", report.mutatedSamples.join(", "));
  process.exit(1);
}

fs.mkdirSync(baselineDir, { recursive: true });
const jsonOut = Object.assign({ generatedBy: "memory-evaluation-generalization.mjs" }, report);
const md = renderGeneralizationMarkdown(report, freeze);
fs.writeFileSync(jsonPath, JSON.stringify(jsonOut, null, 2) + "\n");
fs.writeFileSync(mdPath, md + "\n");
const lockedGen = path.join(baselineDir, "memory-evaluation-report-generalization-v2.5.0.json");
if (!fs.existsSync(lockedGen)) {
  fs.writeFileSync(lockedGen, JSON.stringify(jsonOut, null, 2) + "\n");
  fs.writeFileSync(path.join(baselineDir, "memory-evaluation-report-generalization-v2.5.0.md"), md + "\n");
}
const rv = report.retrievalVersion || retrieval.RETRIEVAL_VERSION;
fs.writeFileSync(path.join(baselineDir, "memory-evaluation-report-generalization-retrieval-v" + rv + ".json"), JSON.stringify(jsonOut, null, 2) + "\n");
fs.writeFileSync(path.join(baselineDir, "memory-evaluation-report-generalization-retrieval-v" + rv + ".md"), md + "\n");

const diag = [];
diag.push("# 泛化失败诊断");
diag.push("");
diag.push("检索版本：`" + report.retrievalVersion + "`；评测器：`" + EVAL_VERSION + "`。");
diag.push("");
diag.push(report.holdoutPolicy);
diag.push("");
diag.push("## 摘要");
diag.push("");
diag.push("- 样本 " + report.counts.total + "（development " + report.counts.development + " / holdout " + report.counts.holdout + "）");
diag.push("- 失败 " + report.diagnosis.uniqueFailures + "（dev " + report.diagnosis.developmentFailures + " / holdout " + report.diagnosis.holdoutFailures + "）");
diag.push("- Recall@1 " + report.metrics.all.recallAt1.display);
diag.push("- holdout Recall@1 " + report.metrics.holdout.recallAt1.display);
diag.push("");
diag.push("## 诊断标签");
diag.push("");
const tags = Object.keys(report.diagnosis.tagCounts).sort();
if (!tags.length) diag.push("无失败。");
tags.forEach((tag) => diag.push("- **" + tag + "** × " + report.diagnosis.tagCounts[tag]));
diag.push("");
diag.push("## 逐条");
diag.push("");
if (!report.diagnosis.failures.length) {
  diag.push("无失败样本。");
} else {
  report.diagnosis.failures.forEach((f) => {
    diag.push("### `" + f.id + "` (" + f.split + " / " + f.scenario + " / " + f.facet + ")");
    diag.push("");
    diag.push("- 查询：" + f.query);
    diag.push("- 期望：" + (f.expectedMemoryIds.join(",") || "∅") + "；动作 " + f.expectedAction);
    diag.push("- 实际：" + (f.actualMemoryIds.join(",") || "∅"));
    diag.push("- 分类意图：" + f.classifiedIntent);
    diag.push("- 评测错误：" + (f.errorTypes || []).join(","));
    diag.push("- 诊断：" + (f.diagnosis || []).join(","));
    diag.push("");
  });
}
diag.push("## 边界说明");
diag.push("");
diag.push("- 闭集 100% 不能外推。原 holdout 已污染，见 `reports/v2.4.0-holdout-contamination.md`。");
diag.push("- 本轮只出诊断，不根据 holdout 改 `js/memory-retrieval.js`。");
diag.push("");
fs.writeFileSync(diagnosisPath, diag.join("\n") + "\n");

const m = report.metrics.all;
function line(label, metric) {
  return "  " + label + ": " + (metric && metric.display ? metric.display : "N/A");
}
console.log("Memory Generalization Evaluation");
console.log("eval", report.evalVersion, "retrieval", report.retrievalVersion);
console.log("dataset", report.datasetId, report.datasetVersion, "n=" + report.counts.total);
console.log("split development", report.counts.development, "holdout", report.counts.holdout);
console.log(line("Recall@1", m.recallAt1));
console.log(line("Recall@3", m.recallAt3));
console.log(line("MRR", m.mrr));
console.log(line("Empty should-be-empty", m.emptyResultAccuracy.shouldBeEmpty));
console.log(line("Empty should-not-be-empty", m.emptyResultAccuracy.shouldNotBeEmpty));
console.log(line("Forbidden sample-level", m.forbiddenRecallRate));
console.log(line("Forbidden record-level", m.forbiddenRecordRecallRate));
console.log(line("holdout Recall@1", report.metrics.holdout.recallAt1));
console.log("unique failures", m.uniqueFailures, "dev", report.diagnosis.developmentFailures, "holdout", report.diagnosis.holdoutFailures);
console.log("wrote", path.relative(root, jsonPath));
console.log("wrote", path.relative(root, mdPath));
console.log("wrote", path.relative(root, diagnosisPath));
