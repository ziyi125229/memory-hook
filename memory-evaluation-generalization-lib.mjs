/**
 * V2.5 generalization evaluation helpers.
 *
 * Reuses V2.3.1 metric math. Does not change Recall/MRR/Empty/Forbidden definitions.
 * Extra slices and diagnosis are additive.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  EVAL_VERSION,
  loadDataset,
  loadRetrieval,
  runEvaluation,
  aggregateFromRows,
  renderMarkdown,
  validateDataset,
} from "./memory-evaluation-lib.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const GEN_DATASET_ID = "memory-eval-gen-v1";
export const GEN_SCENARIOS = [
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
];
export const GEN_FACETS = ["paraphrase", "multi_turn", "entity_confusion", "time_condition", "missing_slot"];
export const GEN_ACTIONS = ["retrieve", "empty", "clarify"];
export const REQUIRED_GEN_FIELDS = ["templateId", "scenario", "facet", "expectedAction"];

export function loadOriginalQueries(rootDir) {
  const root = rootDir || __dirname;
  const data = JSON.parse(fs.readFileSync(path.join(root, "memory-evaluation-dataset.json"), "utf8"));
  return (data.samples || []).map((s) => normalizeQuery(s.query));
}

export function normalizeQuery(query) {
  return String(query || "")
    .replace(/[？?。！!，,、\s]/g, "")
    .trim();
}

export function validateGeneralizationDataset(data, options) {
  const errors = validateDataset(data);
  if (!data || typeof data !== "object") return errors;
  if (data.datasetId !== GEN_DATASET_ID) errors.push("datasetId must be " + GEN_DATASET_ID);
  if (!data.version) errors.push("missing dataset.version");
  const n = (data.samples || []).length;
  if (n < 100 || n > 150) errors.push("generalization size must be 100-150, got " + n);
  const templateSplit = {};
  const ids = new Set();
  const originalQueries = new Set((options && options.originalQueries) || []);
  const scenarios = {};
  const facets = {};
  let holdout = 0;
  (data.samples || []).forEach((sample, index) => {
    const prefix = "samples[" + index + "]";
    REQUIRED_GEN_FIELDS.forEach((field) => {
      if (!sample || sample[field] == null || sample[field] === "") {
        errors.push(prefix + " missing " + field);
      }
    });
    if (!sample) return;
    if (ids.has(sample.id)) errors.push(prefix + " duplicate id");
    ids.add(sample.id);
    if (GEN_SCENARIOS.indexOf(sample.scenario) < 0) errors.push(prefix + " invalid scenario " + sample.scenario);
    if (GEN_FACETS.indexOf(sample.facet) < 0) errors.push(prefix + " invalid facet " + sample.facet);
    if (GEN_ACTIONS.indexOf(sample.expectedAction) < 0) {
      errors.push(prefix + " invalid expectedAction " + sample.expectedAction);
    }
    if (!sample.templateId) errors.push(prefix + " empty templateId");
    if (templateSplit[sample.templateId] && templateSplit[sample.templateId] !== sample.split) {
      errors.push("template " + sample.templateId + " appears in both splits");
    }
    templateSplit[sample.templateId] = sample.split;
    const qn = normalizeQuery(sample.query);
    if (originalQueries.has(qn)) errors.push(prefix + " query copies memory-eval-v1: " + sample.query);
    scenarios[sample.scenario] = (scenarios[sample.scenario] || 0) + 1;
    facets[sample.facet] = (facets[sample.facet] || 0) + 1;
    if (sample.split === "holdout") holdout += 1;
    const shouldEmpty = sample.expectedAction === "empty" || sample.expectedAction === "clarify";
    if (shouldEmpty !== sample.shouldReturnEmpty) {
      errors.push(prefix + " expectedAction " + sample.expectedAction + " must match shouldReturnEmpty=" + shouldEmpty);
    }
    if (sample.expectedAction === "retrieve" && (!sample.expectedMemoryIds || !sample.expectedMemoryIds.length)) {
      errors.push(prefix + " retrieve action needs expectedMemoryIds");
    }
  });
  GEN_SCENARIOS.forEach((sc) => {
    if (!scenarios[sc]) errors.push("missing scenario " + sc);
  });
  GEN_FACETS.forEach((f) => {
    if (!facets[f]) errors.push("missing facet " + f);
  });
  if (n && (holdout / n < 0.25 || holdout / n > 0.4)) {
    errors.push("holdout ratio must be ~30% (25-40%), got " + holdout + "/" + n);
  }
  return errors;
}

export function loadGeneralizationDataset(datasetPath, rootDir) {
  const data = JSON.parse(fs.readFileSync(datasetPath, "utf8"));
  const errors = validateGeneralizationDataset(data, {
    originalQueries: loadOriginalQueries(rootDir),
  });
  if (errors.length) {
    const err = new Error("Invalid generalization dataset:\n" + errors.slice(0, 30).join("\n"));
    err.details = errors;
    throw err;
  }
  loadDataset(datasetPath);
  return data;
}

export function diagnoseSample(sample, row, intent) {
  const tags = [];
  const expectedType = (sample.expectedTypes || [])[0];
  const kind = intent && intent.kind;
  if (!sample.shouldReturnEmpty && expectedType) {
    if (kind === "UNKNOWN") tags.push("INTENT_UNKNOWN");
    else if (kind && kind !== expectedType) tags.push("INTENT_MISMATCH");
  }
  if (!sample.shouldReturnEmpty && row.actualEmpty) tags.push("FILTER_OR_SCORE_EMPTY");
  else if ((row.errorTypes || []).indexOf("MISS") >= 0) tags.push("CANDIDATE_MISS");
  if ((row.errorTypes || []).indexOf("RANKING") >= 0) tags.push("RANKING");
  if ((row.errorTypes || []).indexOf("STATE_ERROR") >= 0) tags.push("STATE_CURRENT_HISTORY");
  if ((row.leakedForbiddenIds || []).length) {
    if (
      sample.facet === "entity_confusion" ||
      sample.scenario === "ENTITY" ||
      sample.scenario === "AMBIGUOUS"
    ) {
      tags.push("ENTITY_LEAK");
    } else if ((row.errorTypes || []).indexOf("LIFECYCLE_ERROR") >= 0) {
      tags.push("LIFECYCLE_LEAK");
    }
  }
  if (sample.facet === "missing_slot" && sample.shouldReturnEmpty && !row.actualEmpty) {
    tags.push("INVENTED_MISSING_SLOT");
  }
  if (sample.expectedAction === "clarify" && !row.actualEmpty) {
    tags.push("GUESSED_INSTEAD_OF_CLARIFY");
  }
  if (!row.passed && !tags.length) tags.push("OTHER");
  return tags;
}

export function enrichRows(dataset, rows, retrieval) {
  const byId = Object.fromEntries((dataset.samples || []).map((s) => [s.id, s]));
  return (rows || []).map((row) => {
    const sample = byId[row.id];
    const intent =
      retrieval && typeof retrieval.classifyRetrievalIntent === "function"
        ? retrieval.classifyRetrievalIntent(sample.query)
        : { kind: "UNKNOWN", focus: "current" };
    return Object.assign({}, row, {
      templateId: sample.templateId,
      scenario: sample.scenario,
      facet: sample.facet,
      expectedAction: sample.expectedAction,
      dialogue: sample.dialogue || [],
      classifiedIntent: intent.kind,
      classifiedFocus: intent.focus,
      diagnosis: row.passed ? [] : diagnoseSample(sample, row, intent),
    });
  });
}

export function sliceMetrics(rows, keyFn) {
  const groups = {};
  (rows || []).forEach((row) => {
    const key = keyFn(row) || "unknown";
    groups[key] = groups[key] || [];
    groups[key].push(row);
  });
  const out = {};
  Object.keys(groups)
    .sort()
    .forEach((key) => {
      out[key] = aggregateFromRows(groups[key]).all;
    });
  return out;
}

export function extraSlices(rows) {
  return {
    byScenario: sliceMetrics(rows, (r) => r.scenario),
    byFacet: sliceMetrics(rows, (r) => r.facet),
    paraphrase: aggregateFromRows((rows || []).filter((r) => r.facet === "paraphrase")).all,
    multiTurn: aggregateFromRows((rows || []).filter((r) => r.facet === "multi_turn")).all,
    entityConfusion: aggregateFromRows((rows || []).filter((r) => r.facet === "entity_confusion")).all,
    timeCondition: aggregateFromRows((rows || []).filter((r) => r.facet === "time_condition")).all,
    missingSlot: aggregateFromRows((rows || []).filter((r) => r.facet === "missing_slot")).all,
  };
}

export function diagnosisSummary(rows) {
  const failed = (rows || []).filter((r) => !r.passed);
  const counts = {};
  failed.forEach((row) => {
    (row.diagnosis || []).forEach((tag) => {
      counts[tag] = (counts[tag] || 0) + 1;
    });
  });
  return {
    uniqueFailures: failed.length,
    developmentFailures: failed.filter((r) => r.split === "development").length,
    holdoutFailures: failed.filter((r) => r.split === "holdout").length,
    tagCounts: counts,
    failures: failed.map((row) => ({
      id: row.id,
      split: row.split,
      scenario: row.scenario,
      facet: row.facet,
      query: row.query,
      expectedMemoryIds: row.expectedMemoryIds,
      actualMemoryIds: row.actualMemoryIds,
      expectedAction: row.expectedAction,
      classifiedIntent: row.classifiedIntent,
      errorTypes: row.errorTypes,
      diagnosis: row.diagnosis,
    })),
  };
}

export function runGeneralizationEvaluation(dataset, retrieval, options) {
  const report = runEvaluation(dataset, retrieval, options || {});
  const rows = enrichRows(dataset, report.rows, retrieval);
  const extra = extraSlices(rows);
  const diagnosis = diagnosisSummary(rows);
  report.rows = rows;
  report.failures = (report.failures || []).map((f) => {
    const row = rows.find((r) => r.id === f.id);
    return Object.assign({}, f, {
      scenario: row && row.scenario,
      facet: row && row.facet,
      classifiedIntent: row && row.classifiedIntent,
      diagnosis: row && row.diagnosis,
    });
  });
  return Object.assign({}, report, {
    generalization: true,
    extra,
    diagnosis,
    holdoutPolicy:
      "Blind Holdout 按 templateId 隔离。本轮不根据 holdout 改生产检索规则。原 memory-eval-v1 holdout 已被 V2.4.0 调优污染，不能当作独立盲测。",
  });
}

function fmt(metric, kind) {
  if (!metric || metric.value == null) return "N/A";
  if (kind === "avg") return metric.display + " (n=" + metric.denom + ")";
  return metric.display + " (" + metric.numer + "/" + metric.denom + ")";
}

export function renderGeneralizationMarkdown(report, freeze) {
  const lines = [];
  const forCore = Object.assign({}, report, {
    baseline: {
      hasBaseline: false,
      note: "泛化集与闭集不是同一批样本，不在此表做 Δ。",
      changes: [],
    },
  });
  lines.push(renderMarkdown(forCore));
  lines.push("## 泛化切片（附加，不改变 V2.3.1 口径）");
  lines.push("");
  lines.push("| 切片 | 样本 | Recall@1 | Recall@3 | MRR | Empty 应空 | Empty 应非空 | Forbidden |");
  lines.push("| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |");
  const slices = [
    ["口语转述 paraphrase", report.extra.paraphrase],
    ["多轮指代 multi_turn", report.extra.multiTurn],
    ["实体混淆 entity_confusion", report.extra.entityConfusion],
    ["时间条件 time_condition", report.extra.timeCondition],
    ["缺失拒绝编造 missing_slot", report.extra.missingSlot],
  ];
  slices.forEach(([name, m]) => {
    lines.push(
      "| " +
        name +
        " | " +
        m.samples +
        " | " +
        fmt(m.recallAt1) +
        " | " +
        fmt(m.recallAt3) +
        " | " +
        fmt(m.mrr, "avg") +
        " | " +
        fmt(m.emptyResultAccuracy.shouldBeEmpty) +
        " | " +
        fmt(m.emptyResultAccuracy.shouldNotBeEmpty) +
        " | " +
        fmt(m.forbiddenRecallRate) +
        " |"
    );
  });
  lines.push("");
  lines.push("## 按 scenario 指标");
  lines.push("");
  lines.push("| scenario | 样本 | 失败 | Recall@1 | Empty 应空 | Forbidden |");
  lines.push("| --- | ---: | ---: | ---: | ---: | ---: |");
  Object.keys(report.extra.byScenario).forEach((name) => {
    const m = report.extra.byScenario[name];
    lines.push(
      "| " +
        name +
        " | " +
        m.samples +
        " | " +
        m.uniqueFailures +
        " | " +
        fmt(m.recallAt1) +
        " | " +
        fmt(m.emptyResultAccuracy.shouldBeEmpty) +
        " | " +
        fmt(m.forbiddenRecallRate) +
        " |"
    );
  });
  lines.push("");
  lines.push("## 失败诊断");
  lines.push("");
  lines.push(report.holdoutPolicy);
  lines.push("");
  lines.push(
    "失败 " +
      report.diagnosis.uniqueFailures +
      "（development " +
      report.diagnosis.developmentFailures +
      " / holdout " +
      report.diagnosis.holdoutFailures +
      "）。诊断标签不是「缺关键词」的统称。"
  );
  lines.push("");
  lines.push("| 诊断标签 | 次数 |");
  lines.push("| --- | ---: |");
  const tags = Object.keys(report.diagnosis.tagCounts).sort();
  if (!tags.length) lines.push("| （无） | 0 |");
  tags.forEach((tag) => {
    lines.push("| " + tag + " | " + report.diagnosis.tagCounts[tag] + " |");
  });
  lines.push("");
  if (report.diagnosis.failures.length) {
    lines.push("| ID | split | scenario | 意图 | 诊断 | 查询 |");
    lines.push("| --- | --- | --- | --- | --- | --- |");
    report.diagnosis.failures.forEach((f) => {
      lines.push(
        "| `" +
          f.id +
          "` | " +
          f.split +
          " | " +
          f.scenario +
          " | " +
          (f.classifiedIntent || "") +
          " | " +
          (f.diagnosis || []).join(",") +
          " | " +
          String(f.query || "").replace(/\|/g, "\\|") +
          " |"
      );
    });
    lines.push("");
  }
  lines.push("## 与冻结的 V2.4.0 闭集对比");
  lines.push("");
  if (freeze && freeze.metrics && freeze.metrics.all) {
    const a = freeze.metrics.all;
    const b = report.metrics.all;
    lines.push("| 集合 | 检索 | Recall@1 | 失败 | 说明 |");
    lines.push("| --- | --- | ---: | ---: | --- |");
    lines.push(
      "| memory-eval-v1（闭集） | " +
        freeze.retrievalVersion +
        " | " +
        fmt(a.recallAt1) +
        " | " +
        a.uniqueFailures +
        " | holdout 已被 V2.4 调优污染 |"
    );
    lines.push(
      "| memory-eval-gen-v1（泛化） | " +
        report.retrievalVersion +
        " | " +
        fmt(b.recallAt1) +
        " | " +
        b.uniqueFailures +
        " | 独立查询与模板隔离 |"
    );
  } else {
    lines.push("未找到 V2.4.0 冻结报告，无法并列对比。");
  }
  lines.push("");
  lines.push("评测器版本仍为 `" + EVAL_VERSION + "`。本阶段未修改生产检索规则。");
  lines.push("");
  return lines.join("\n");
}

export { loadRetrieval, EVAL_VERSION };
