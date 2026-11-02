#!/usr/bin/env node
/**
 * Memory Hook — evaluation runner
 *
 * npm run evaluate:memory
 * Reads memory-evaluation-dataset.json and writes reports/.
 * Latest reports overwrite reports/memory-evaluation-report.{json,md}.
 * V2.3.0 / V2.3.1 baselines are locked. New runs snapshot by retrievalVersion.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  EVAL_VERSION,
  loadDataset,
  loadRetrieval,
  runEvaluation,
  renderMarkdown,
  comparablePayload,
} from "./memory-evaluation-lib.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const datasetPath = path.join(root, "memory-evaluation-dataset.json");
const reportDir = path.join(root, "reports");
const baselineDir = path.join(reportDir, "baselines");
const jsonPath = path.join(reportDir, "memory-evaluation-report.json");
const mdPath = path.join(reportDir, "memory-evaluation-report.md");

function readJson(file) {
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (_err) {
    return null;
  }
}

const LOCKED_BASELINES = ["2.3.0", "2.3.1"];
const LOCKED_RETRIEVAL_SNAPSHOTS = ["2.4.0"];

function lockedBaselinePath(version, ext) {
  return path.join(baselineDir, "memory-evaluation-report-v" + version + "." + ext);
}

function retrievalSnapshotPath(retrievalVersion, ext) {
  return path.join(baselineDir, "memory-evaluation-report-retrieval-v" + retrievalVersion + "." + ext);
}

function archiveCurrentReport(current) {
  if (!current || !current.evalVersion) return;
  fs.mkdirSync(baselineDir, { recursive: true });
  if (LOCKED_BASELINES.indexOf(String(current.evalVersion)) >= 0) return;
  const destJson = lockedBaselinePath(current.evalVersion, "json");
  const destMd = lockedBaselinePath(current.evalVersion, "md");
  if (!fs.existsSync(destJson) && fs.existsSync(jsonPath)) fs.copyFileSync(jsonPath, destJson);
  if (!fs.existsSync(destMd) && fs.existsSync(mdPath)) fs.copyFileSync(mdPath, destMd);
}

const dataset = loadDataset(datasetPath);
const retrieval = loadRetrieval(root);
const currentOnDisk = readJson(jsonPath);
archiveCurrentReport(currentOnDisk);

const previous =
  readJson(lockedBaselinePath("2.3.1", "json")) ||
  readJson(lockedBaselinePath("2.3.0", "json")) ||
  currentOnDisk;
const report = runEvaluation(dataset, retrieval, {
  previousReport: previous && previous.metrics ? previous : previous,
});

if (report.mutatedSamples.length) {
  console.error("Evaluation mutated memories for:", report.mutatedSamples.join(", "));
  process.exit(1);
}

fs.mkdirSync(reportDir, { recursive: true });
const jsonOut = Object.assign(
  {
    generatedBy: "memory-evaluation.mjs",
    comparable: comparablePayload(report),
  },
  report
);
fs.writeFileSync(jsonPath, JSON.stringify(jsonOut, null, 2) + "\n");
fs.writeFileSync(mdPath, renderMarkdown(report) + "\n");

LOCKED_BASELINES.forEach(function (version) {
  if (fs.existsSync(lockedBaselinePath(version, "json"))) return;
  if (EVAL_VERSION === version) {
    fs.writeFileSync(lockedBaselinePath(version, "json"), JSON.stringify(jsonOut, null, 2) + "\n");
    fs.writeFileSync(lockedBaselinePath(version, "md"), renderMarkdown(report) + "\n");
  }
});

const retrievalVersion = report.retrievalVersion || retrieval.RETRIEVAL_VERSION;
if (retrievalVersion && LOCKED_RETRIEVAL_SNAPSHOTS.indexOf(String(retrievalVersion)) < 0) {
  fs.writeFileSync(retrievalSnapshotPath(retrievalVersion, "json"), JSON.stringify(jsonOut, null, 2) + "\n");
  fs.writeFileSync(retrievalSnapshotPath(retrievalVersion, "md"), renderMarkdown(report) + "\n");
} else if (retrievalVersion && !fs.existsSync(retrievalSnapshotPath(retrievalVersion, "json"))) {
  fs.writeFileSync(retrievalSnapshotPath(retrievalVersion, "json"), JSON.stringify(jsonOut, null, 2) + "\n");
  fs.writeFileSync(retrievalSnapshotPath(retrievalVersion, "md"), renderMarkdown(report) + "\n");
}

const m = report.metrics.all;
function line(label, metric) {
  return "  " + label + ": " + (metric && metric.display ? metric.display : "N/A");
}

console.log("Memory Evaluation " + report.evalVersion);
console.log("dataset", report.datasetId, report.datasetVersion, "n=" + report.counts.total);
console.log("split development", report.counts.development, "holdout", report.counts.holdout);
console.log(line("Recall@1", m.recallAt1));
console.log(line("Recall@3", m.recallAt3));
console.log(line("MRR", m.mrr));
console.log(line("Empty should-be-empty", m.emptyResultAccuracy.shouldBeEmpty));
console.log(line("Empty should-not-be-empty", m.emptyResultAccuracy.shouldNotBeEmpty));
console.log(line("Forbidden sample-level", m.forbiddenRecallRate));
console.log(line("Forbidden record-level", m.forbiddenRecordRecallRate));
console.log(line("ID consistency", m.memoryIdConsistency));
console.log(line("Category accuracy", m.categoryAccuracy));
console.log(line("State accuracy", m.stateAccuracy));
console.log("unique failures", m.uniqueFailures, "error tags", m.errorTagTotal);
console.log("recomputed from rows", report.metricsRecomputedFromRows);
console.log("baseline", report.baseline.hasBaseline ? "compared" : "无基线");
console.log("wrote", path.relative(root, jsonPath));
console.log("wrote", path.relative(root, mdPath));
if (retrievalVersion) {
  console.log("archived", path.relative(root, retrievalSnapshotPath(retrievalVersion, "json")));
}
