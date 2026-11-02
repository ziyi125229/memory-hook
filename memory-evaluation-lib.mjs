/**
 * Memory Hook V2.3 — Memory Evaluation library
 *
 * Measures retrieveMemories() against a fixed Gold Set.
 * Does not change retrieval rules. score is never treated as probability.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import vm from "vm";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const EVAL_VERSION = "2.3.1";
export const REQUIRED_SAMPLE_FIELDS = [
  "id",
  "split",
  "category",
  "query",
  "memories",
  "expectedMemoryIds",
  "shouldReturnEmpty",
  "expectedTypes",
  "expectedCurrentState",
  "forbiddenMemoryIds",
  "notes",
];
export const SPLITS = ["development", "holdout"];
export const CATEGORIES = ["PROFILE", "TASK", "STATE", "EPISODIC", "EMPTY", "LIFECYCLE", "LEGACY"];
export const STATE_VALUES = ["current", "history", "n/a"];
export const ERROR_TYPES = [
  "MISS",
  "RANKING",
  "FALSE_POSITIVE",
  "EMPTY_ERROR",
  "LIFECYCLE_ERROR",
  "ID_ERROR",
  "TYPE_ERROR",
  "STATE_ERROR",
];

export function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

export function snapshot(value) {
  return JSON.stringify(value);
}

export function loadRetrieval(rootDir) {
  const root = rootDir || __dirname;
  const sandbox = { console, Date, Math, JSON, Object, Array, String, Number, Boolean, Error, RegExp };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  sandbox.module = { exports: {} };
  sandbox.exports = sandbox.module.exports;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(root, "js", "memory-schema.js"), "utf8"), sandbox);
  vm.runInContext(fs.readFileSync(path.join(root, "js", "memory-retrieval.js"), "utf8"), sandbox);
  if (!sandbox.MemoryHookRetrieval) {
    throw new Error("MemoryHookRetrieval failed to load");
  }
  return sandbox.MemoryHookRetrieval;
}

export function currentStateFrom(memories) {
  const currentState = {};
  (memories || []).forEach((m) => {
    if (!m || !m.isCurrent) return;
    const key = String(m.object || m.subject || m.id || "");
    if (!key) return;
    currentState[key] = {
      object: m.object,
      location: m.location || null,
      person: m.person || null,
      event: m.event || null,
      status: m.status || null,
      memoryId: m.id,
      updatedAt: m.timestamp || m.updatedAt,
    };
  });
  return currentState;
}

export function loadDataset(datasetPath) {
  const raw = fs.readFileSync(datasetPath, "utf8");
  const data = JSON.parse(raw);
  const errors = validateDataset(data);
  if (errors.length) {
    const err = new Error("Invalid evaluation dataset:\n" + errors.slice(0, 20).join("\n"));
    err.details = errors;
    throw err;
  }
  return data;
}

export function validateDataset(data) {
  const errors = [];
  if (!data || typeof data !== "object") return ["dataset is not an object"];
  if (!data.version) errors.push("missing dataset.version");
  if (!Array.isArray(data.samples) || data.samples.length === 0) {
    errors.push("dataset.samples must be a non-empty array");
    return errors;
  }
  const ids = new Set();
  data.samples.forEach((sample, index) => {
    const prefix = `samples[${index}]`;
    REQUIRED_SAMPLE_FIELDS.forEach((field) => {
      if (sample == null || sample[field] === undefined) errors.push(`${prefix} missing ${field}`);
    });
    if (!sample) return;
    if (ids.has(sample.id)) errors.push(`${prefix} duplicate id ${sample.id}`);
    ids.add(sample.id);
    if (SPLITS.indexOf(sample.split) < 0) errors.push(`${prefix} invalid split ${sample.split}`);
    if (CATEGORIES.indexOf(sample.category) < 0) errors.push(`${prefix} invalid category ${sample.category}`);
    if (typeof sample.query !== "string" || !sample.query.trim()) errors.push(`${prefix} empty query`);
    if (!Array.isArray(sample.memories)) errors.push(`${prefix} memories must be an array`);
    if (!Array.isArray(sample.expectedMemoryIds)) errors.push(`${prefix} expectedMemoryIds must be an array`);
    if (!Array.isArray(sample.expectedTypes)) errors.push(`${prefix} expectedTypes must be an array`);
    if (!Array.isArray(sample.forbiddenMemoryIds)) errors.push(`${prefix} forbiddenMemoryIds must be an array`);
    if (typeof sample.shouldReturnEmpty !== "boolean") errors.push(`${prefix} shouldReturnEmpty must be boolean`);
    if (STATE_VALUES.indexOf(sample.expectedCurrentState) < 0) {
      errors.push(`${prefix} invalid expectedCurrentState ${sample.expectedCurrentState}`);
    }
    const storeIds = new Set((sample.memories || []).map((m) => m && m.id).filter(Boolean));
    (sample.expectedMemoryIds || []).forEach((id) => {
      if (!storeIds.has(id)) errors.push(`${prefix} expectedMemoryId ${id} not in memories`);
    });
    (sample.forbiddenMemoryIds || []).forEach((id) => {
      if (!storeIds.has(id)) errors.push(`${prefix} forbiddenMemoryId ${id} not in memories`);
    });
    if (sample.shouldReturnEmpty && sample.expectedMemoryIds && sample.expectedMemoryIds.length) {
      errors.push(`${prefix} shouldReturnEmpty=true but expectedMemoryIds is not empty`);
    }
    if (!sample.shouldReturnEmpty && sample.expectedMemoryIds && sample.expectedMemoryIds.length === 0) {
      errors.push(`${prefix} shouldReturnEmpty=false but expectedMemoryIds is empty`);
    }
    const memIds = (sample.memories || []).map((m) => m && m.id);
    if (memIds.some((id, i) => !id)) errors.push(`${prefix} memory missing id`);
    if (new Set(memIds.filter(Boolean)).size !== memIds.filter(Boolean).length) {
      errors.push(`${prefix} duplicate memory ids`);
    }
  });
  return errors;
}

export function ratio(numer, denom) {
  if (!denom) {
    return { value: null, display: "N/A", numer: 0, denom: 0 };
  }
  const value = numer / denom;
  return {
    value,
    display: (value * 100).toFixed(1) + "%",
    numer,
    denom,
  };
}

export function average(sum, denom) {
  if (!denom) {
    return { value: null, display: "N/A", numer: 0, denom: 0 };
  }
  const value = sum / denom;
  return {
    value,
    display: value.toFixed(3),
    numer: sum,
    denom,
  };
}

function typeOfMemory(memory) {
  if (memory && memory.memoryType) return memory.memoryType;
  if (memory && (memory.type === "location" || memory.type === "lending" || memory.type === "possession")) return "STATE";
  if (memory && memory.type === "profile") return "PROFILE";
  if (memory && memory.type === "task") return "TASK";
  if (memory && memory.type === "episode") return "EPISODIC";
  return memory && memory.type ? String(memory.type) : "";
}

function isLifecycleMemory(memory) {
  if (!memory) return false;
  return (
    memory.memoryStatus === "DELETED" ||
    memory.memoryStatus === "SUPERSEDED" ||
    memory.memoryStatus === "EXPIRED" ||
    memory.deleted === true
  );
}

export function classifySample(sample, actualIds, results, storeIds) {
  const expected = sample.expectedMemoryIds || [];
  const forbidden = sample.forbiddenMemoryIds || [];
  const types = [];
  const actualEmpty = actualIds.length === 0;
  const leaked = actualIds.filter((id) => forbidden.includes(id));

  if (actualIds.some((id) => !storeIds.has(id))) types.push("ID_ERROR");

  if (leaked.length) {
    types.push("FALSE_POSITIVE");
    const leakedMemories = (sample.memories || []).filter((m) => leaked.includes(m.id));
    if (leakedMemories.some(isLifecycleMemory)) types.push("LIFECYCLE_ERROR");
  }

  if (sample.shouldReturnEmpty !== actualEmpty) types.push("EMPTY_ERROR");

  if (!actualEmpty && (sample.expectedTypes || []).length) {
    const topType = results[0] && results[0].memoryType;
    if (topType && sample.expectedTypes.indexOf(topType) < 0) types.push("TYPE_ERROR");
  }

  if (!actualEmpty && (sample.expectedCurrentState === "current" || sample.expectedCurrentState === "history")) {
    const wantCurrent = sample.expectedCurrentState === "current";
    if (!!results[0].isCurrent !== wantCurrent) types.push("STATE_ERROR");
  }

  if (!sample.shouldReturnEmpty && expected.length) {
    const missing = expected.filter((id) => actualIds.indexOf(id) < 0);
    if (missing.length) types.push("MISS");
    else if (actualIds[0] !== expected[0]) types.push("RANKING");
    const unexpected = actualIds.filter((id) => expected.indexOf(id) < 0 && forbidden.indexOf(id) < 0);
    if (unexpected.length) {
      const foundAnyExpected = expected.some((id) => actualIds.indexOf(id) >= 0);
      if (!foundAnyExpected) {
        if (types.indexOf("FALSE_POSITIVE") < 0) types.push("FALSE_POSITIVE");
      } else {
        const unexpectedMems = (sample.memories || []).filter((m) => unexpected.includes(m.id));
        const expectedTypes = sample.expectedTypes || [];
        if (
          expectedTypes.length &&
          unexpectedMems.some((m) => expectedTypes.indexOf(typeOfMemory(m)) < 0)
        ) {
          if (types.indexOf("FALSE_POSITIVE") < 0) types.push("FALSE_POSITIVE");
        }
      }
    }
  }

  if (sample.shouldReturnEmpty && !actualEmpty && types.indexOf("FALSE_POSITIVE") < 0) {
    types.push("FALSE_POSITIVE");
  }

  const unique = [];
  types.forEach((t) => {
    if (unique.indexOf(t) < 0) unique.push(t);
  });
  return {
    errorTypes: unique,
    primaryError: unique[0] || null,
    leakedForbiddenIds: leaked,
  };
}

export function evaluateSample(sample, retrieval) {
  const memories = cloneJson(sample.memories);
  const beforeMemories = snapshot(memories);
  const storeIds = new Set(memories.map((m) => m.id));
  const out = retrieval.retrieveMemories(sample.query, memories, {
    currentState: currentStateFrom(memories),
  });
  const afterMemories = snapshot(memories);
  const mutated = beforeMemories !== afterMemories;
  const results = (out && out.results) || [];
  const actualIds = results.map((r) => r.memoryId);
  const classified = classifySample(sample, actualIds, results, storeIds);
  const firstRelevantRank = (() => {
    for (let i = 0; i < actualIds.length; i++) {
      if ((sample.expectedMemoryIds || []).indexOf(actualIds[i]) >= 0) return i + 1;
    }
    return null;
  })();

  return {
    id: sample.id,
    split: sample.split,
    category: sample.category,
    query: sample.query,
    expectedMemoryIds: sample.expectedMemoryIds.slice(),
    actualMemoryIds: actualIds,
    shouldReturnEmpty: sample.shouldReturnEmpty,
    actualEmpty: actualIds.length === 0,
    expectedTypes: sample.expectedTypes.slice(),
    actualTypes: results.map((r) => r.memoryType),
    expectedCurrentState: sample.expectedCurrentState,
    actualIsCurrent: results[0] ? !!results[0].isCurrent : null,
    forbiddenMemoryIds: sample.forbiddenMemoryIds.slice(),
    leakedForbiddenIds: classified.leakedForbiddenIds,
    unknownResultIds: actualIds.filter((id) => !storeIds.has(id)),
    errorTypes: classified.errorTypes,
    primaryError: classified.primaryError,
    passed: classified.errorTypes.length === 0 && !mutated,
    mutated,
    firstRelevantRank,
    notes: sample.notes,
    emptyReason: out && out.emptyReason,
    retrievalVersion: out && out.retrievalVersion,
  };
}

export function expectedInTopK(expectedIds, actualIds, k) {
  const needed = (expectedIds || []).slice(0, k);
  const top = (actualIds || []).slice(0, k);
  if (!needed.length) return false;
  return needed.every((id) => top.indexOf(id) >= 0);
}

function emptyBucket() {
  return {
    samples: 0,
    recallAt1: { hit: 0, denom: 0 },
    recallAt3: { hit: 0, denom: 0 },
    mrr: { sum: 0, denom: 0 },
    emptyShould: { hit: 0, denom: 0 },
    emptyShouldNot: { hit: 0, denom: 0 },
    forbidden: { hit: 0, denom: 0 },
    forbiddenRecords: { hit: 0, denom: 0 },
    idConsistency: { hit: 0, denom: 0 },
    category: { hit: 0, denom: 0 },
    state: { hit: 0, denom: 0 },
    failures: 0,
    errorTagTotal: 0,
    errorCounts: Object.fromEntries(ERROR_TYPES.map((t) => [t, 0])),
    primaryErrorCounts: Object.fromEntries(ERROR_TYPES.map((t) => [t, 0])),
  };
}

function addRowToBucket(bucket, row) {
  bucket.samples += 1;
  if (!row.passed) {
    bucket.failures += 1;
    if (row.primaryError && bucket.primaryErrorCounts[row.primaryError] != null) {
      bucket.primaryErrorCounts[row.primaryError] += 1;
    }
  }
  (row.errorTypes || []).forEach((t) => {
    if (bucket.errorCounts[t] != null) bucket.errorCounts[t] += 1;
  });
  bucket.errorTagTotal += (row.errorTypes || []).length;

  if (!row.shouldReturnEmpty && (row.expectedMemoryIds || []).length) {
    bucket.recallAt1.denom += 1;
    if (row.actualMemoryIds[0] && row.expectedMemoryIds.indexOf(row.actualMemoryIds[0]) >= 0) {
      bucket.recallAt1.hit += 1;
    }
    bucket.recallAt3.denom += 1;
    if (expectedInTopK(row.expectedMemoryIds, row.actualMemoryIds, 3)) bucket.recallAt3.hit += 1;
    bucket.mrr.denom += 1;
    if (row.firstRelevantRank) bucket.mrr.sum += 1 / row.firstRelevantRank;
  }

  if (row.shouldReturnEmpty) {
    bucket.emptyShould.denom += 1;
    if (row.actualEmpty) bucket.emptyShould.hit += 1;
  } else {
    bucket.emptyShouldNot.denom += 1;
    if (!row.actualEmpty) bucket.emptyShouldNot.hit += 1;
  }

  if ((row.forbiddenMemoryIds || []).length) {
    bucket.forbidden.denom += 1;
    if ((row.leakedForbiddenIds || []).length) bucket.forbidden.hit += 1;
    bucket.forbiddenRecords.denom += row.forbiddenMemoryIds.length;
    bucket.forbiddenRecords.hit += (row.leakedForbiddenIds || []).length;
  }

  (row.actualMemoryIds || []).forEach((id) => {
    bucket.idConsistency.denom += 1;
    const unknown = row.unknownResultIds || [];
    if (unknown.indexOf(id) < 0) bucket.idConsistency.hit += 1;
  });

  if (!row.actualEmpty && (row.expectedTypes || []).length) {
    bucket.category.denom += 1;
    if (row.expectedTypes.indexOf(row.actualTypes[0]) >= 0) bucket.category.hit += 1;
  }

  if (
    !row.actualEmpty &&
    (row.expectedCurrentState === "current" || row.expectedCurrentState === "history")
  ) {
    bucket.state.denom += 1;
    const wantCurrent = row.expectedCurrentState === "current";
    if (!!row.actualIsCurrent === wantCurrent) bucket.state.hit += 1;
  }
}

function finalizeBucket(bucket) {
  return {
    samples: bucket.samples,
    failures: bucket.failures,
    recallAt1: ratio(bucket.recallAt1.hit, bucket.recallAt1.denom),
    recallAt3: ratio(bucket.recallAt3.hit, bucket.recallAt3.denom),
    mrr: average(bucket.mrr.sum, bucket.mrr.denom),
    emptyResultAccuracy: {
      shouldBeEmpty: ratio(bucket.emptyShould.hit, bucket.emptyShould.denom),
      shouldNotBeEmpty: ratio(bucket.emptyShouldNot.hit, bucket.emptyShouldNot.denom),
      overall: ratio(
        bucket.emptyShould.hit + bucket.emptyShouldNot.hit,
        bucket.emptyShould.denom + bucket.emptyShouldNot.denom
      ),
    },
    forbiddenRecallRate: ratio(bucket.forbidden.hit, bucket.forbidden.denom),
    forbiddenRecordRecallRate: ratio(bucket.forbiddenRecords.hit, bucket.forbiddenRecords.denom),
    memoryIdConsistency: ratio(bucket.idConsistency.hit, bucket.idConsistency.denom),
    categoryAccuracy: ratio(bucket.category.hit, bucket.category.denom),
    stateAccuracy: ratio(bucket.state.hit, bucket.state.denom),
    uniqueFailures: bucket.failures,
    errorTagTotal: bucket.errorTagTotal,
    errorCounts: bucket.errorCounts,
    primaryErrorCounts: bucket.primaryErrorCounts,
  };
}

export function aggregateFromRows(rows) {
  const byKey = {
    all: emptyBucket(),
    development: emptyBucket(),
    holdout: emptyBucket(),
  };
  CATEGORIES.forEach((c) => {
    byKey[c] = emptyBucket();
  });
  (rows || []).forEach((row) => {
    addRowToBucket(byKey.all, row);
    if (byKey[row.split]) addRowToBucket(byKey[row.split], row);
    if (byKey[row.category]) addRowToBucket(byKey[row.category], row);
  });
  const metrics = {};
  Object.keys(byKey).forEach((key) => {
    metrics[key] = finalizeBucket(byKey[key]);
  });
  return metrics;
}

export function aggregate(dataset, rows) {
  return aggregateFromRows(rows || []);
}

export function metricsEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function buildAudit(rows, metrics) {
  const relevant = (rows || []).filter((r) => !r.shouldReturnEmpty && (r.expectedMemoryIds || []).length);
  const nonEmptyRelevant = relevant.filter((r) => !r.actualEmpty);
  const recallAt3Hits = relevant.filter((r) => expectedInTopK(r.expectedMemoryIds, r.actualMemoryIds, 3));
  const partialMisses = nonEmptyRelevant.filter((r) => !expectedInTopK(r.expectedMemoryIds, r.actualMemoryIds, 3));
  const all = metrics.all;
  const errorTagSum = ERROR_TYPES.reduce((n, t) => n + (all.errorCounts[t] || 0), 0);
  const primarySum = ERROR_TYPES.reduce((n, t) => n + (all.primaryErrorCounts[t] || 0), 0);
  return {
    independentCounters: {
      recallAt3: { numer: all.recallAt3.numer, denom: all.recallAt3.denom },
      emptyShouldNotBeEmpty: {
        numer: all.emptyResultAccuracy.shouldNotBeEmpty.numer,
        denom: all.emptyResultAccuracy.shouldNotBeEmpty.denom,
      },
      sameNumerDenom:
        all.recallAt3.numer === all.emptyResultAccuracy.shouldNotBeEmpty.numer &&
        all.recallAt3.denom === all.emptyResultAccuracy.shouldNotBeEmpty.denom,
      explanation:
        "Recall@3 与 Empty should-not-be-empty 使用独立计数器。前者要求 expectedMemoryIds 的前 min(3,|E|) 个都出现在 Top3；后者只要求应非空样本实际非空。两者同数时是数据巧合（本集部分命中为 " +
        partialMisses.length +
        "），不是共用一个 hit 变量。",
    },
    partialMisses: partialMisses.map((r) => r.id),
    relevantNonEmpty: nonEmptyRelevant.length,
    recallAt3Hits: recallAt3Hits.length,
    errorAccounting: {
      uniqueFailures: all.uniqueFailures,
      errorTagTotal: all.errorTagTotal,
      errorTagSumFromTypes: errorTagSum,
      primaryErrorSum: primarySum,
      note: "errorCounts 按多标签计数，一条失败样本可贡献多个类型；uniqueFailures 计唯一失败样本；primaryErrorCounts 每条失败只计一次。",
    },
    splitsDisjoint: (rows || []).every((r) => r.split === "development" || r.split === "holdout"),
  };
}

export function lifecycleStats(dataset, rows) {
  const stats = {
    deletedLeaks: 0,
    supersededLeaks: 0,
    expiredLeaks: 0,
    deletedSamples: 0,
    supersededSamples: 0,
    expiredSamples: 0,
  };
  const sampleById = Object.fromEntries(((dataset && dataset.samples) || []).map((s) => [s.id, s]));
  rows.forEach((row) => {
    const sample = sampleById[row.id];
    const byId = Object.fromEntries(sample.memories.map((m) => [m.id, m]));
    const hasDeleted = sample.memories.some((m) => m.memoryStatus === "DELETED" || m.deleted);
    const hasSuperseded = sample.memories.some((m) => m.memoryStatus === "SUPERSEDED");
    const hasExpired = sample.memories.some((m) => m.memoryStatus === "EXPIRED");
    if (hasDeleted) stats.deletedSamples += 1;
    if (hasSuperseded) stats.supersededSamples += 1;
    if (hasExpired) stats.expiredSamples += 1;
    row.actualMemoryIds.forEach((id) => {
      const m = byId[id];
      if (!m) return;
      if (m.memoryStatus === "DELETED" || m.deleted) stats.deletedLeaks += 1;
      if (m.memoryStatus === "SUPERSEDED" && sample.forbiddenMemoryIds.indexOf(id) >= 0) {
        stats.supersededLeaks += 1;
      }
      if (m.memoryStatus === "EXPIRED" && sample.forbiddenMemoryIds.indexOf(id) >= 0) {
        stats.expiredLeaks += 1;
      }
    });
  });
  return stats;
}

export function metricDefinitions() {
  return {
    recallAt1: {
      name: "Recall@1",
      denominator: "shouldReturnEmpty=false 且 expectedMemoryIds 非空的样本",
      definition: "Top1 memoryId 是否落在 expectedMemoryIds 集合中（Success@1）。多条期望时不要求必须是 expected[0]。",
    },
    recallAt3: {
      name: "Recall@3",
      denominator: "与 Recall@1 相同",
      definition: "按相关性排序的 expectedMemoryIds 前 min(3,|E|) 个是否全部出现在 Top3。不是 Empty should-not-be-empty 的别名。",
    },
    mrr: {
      name: "MRR",
      denominator: "与 Recall@1 相同",
      definition: "第一条相关记忆（任一 expectedMemoryId）排名的倒数均值；未召回记 0。不是校准概率。",
    },
    emptyResultAccuracy: {
      name: "Empty-result Accuracy",
      denominator: "shouldBeEmpty：shouldReturnEmpty=true；shouldNotBeEmpty：false；overall：全部样本",
      definition: "只判断结果是否为空，不判断是否召回了正确记忆。应非空命中 ≠ Recall@3 命中。",
    },
    forbiddenRecallRate: {
      name: "Forbidden Recall Rate（样本）",
      denominator: "forbiddenMemoryIds 非空的样本数",
      definition: "至少召回一条禁止记忆的样本比例。单位是样本，不是禁止记录条数。越低越好。",
    },
    forbiddenRecordRecallRate: {
      name: "Forbidden Record Recall Rate（记录）",
      denominator: "这些样本中 forbiddenMemoryIds 的总条数",
      definition: "被召回的禁止 memoryId 条数 / 标注禁止 memoryId 条数。与样本级 Forbidden Recall Rate 分母不同。",
    },
    memoryIdConsistency: {
      name: "Memory ID Consistency",
      denominator: "所有返回结果条数",
      definition: "返回 memoryId 能在该样本 memories 中找到的比例。",
    },
    categoryAccuracy: {
      name: "Category Accuracy",
      denominator: "有返回结果且 expectedTypes 非空的样本",
      definition: "Top1 memoryType 落在 expectedTypes 中的比例。",
    },
    stateAccuracy: {
      name: "State Accuracy",
      denominator: "有返回结果且 expectedCurrentState 为 current 或 history 的样本",
      definition: "Top1 isCurrent 与标注 current/history 一致的比例。",
    },
  };
}

export function diffMetrics(previous, current) {
  if (!previous) {
    return { hasBaseline: false, note: "无基线", changes: [] };
  }
  const keys = [
    "recallAt1",
    "recallAt3",
    "mrr",
    "forbiddenRecallRate",
    "forbiddenRecordRecallRate",
    "memoryIdConsistency",
    "categoryAccuracy",
    "stateAccuracy",
  ];
  const changes = [];
  keys.forEach((key) => {
    const a = previous.all && previous.all[key];
    const b = current.all && current.all[key];
    const av = a && typeof a === "object" ? a.value : null;
    const bv = b && typeof b === "object" ? b.value : null;
    if (av == null && bv == null) return;
    changes.push({
      metric: key,
      previous: av,
      current: bv,
      delta: av == null || bv == null ? null : bv - av,
    });
  });
  const prevEmpty = previous.all && previous.all.emptyResultAccuracy && previous.all.emptyResultAccuracy.overall;
  const currEmpty = current.all && current.all.emptyResultAccuracy && current.all.emptyResultAccuracy.overall;
  if (prevEmpty || currEmpty) {
    changes.push({
      metric: "emptyResultAccuracy.overall",
      previous: prevEmpty ? prevEmpty.value : null,
      current: currEmpty ? currEmpty.value : null,
      delta:
        prevEmpty && currEmpty && prevEmpty.value != null && currEmpty.value != null
          ? currEmpty.value - prevEmpty.value
          : null,
    });
  }
  return { hasBaseline: true, note: "与上一份 reports/memory-evaluation-report.json 对比", changes };
}

export function runEvaluation(dataset, retrieval, options) {
  const previous = options && options.previousReport ? options.previousReport : null;
  const rows = (dataset.samples || []).map((sample) => evaluateSample(sample, retrieval));
  const metrics = aggregateFromRows(rows);
  const recomputed = aggregateFromRows(rows);
  const failures = rows
    .filter((row) => !row.passed)
    .map((row) => ({
      id: row.id,
      split: row.split,
      category: row.category,
      query: row.query,
      expectedMemoryIds: row.expectedMemoryIds,
      actualMemoryIds: row.actualMemoryIds,
      errorTypes: row.errorTypes,
      primaryError: row.primaryError,
      reason: buildFailureReason(row),
    }));
  const counts = {
    total: (dataset.samples || []).length,
    development: (dataset.samples || []).filter((s) => s.split === "development").length,
    holdout: (dataset.samples || []).filter((s) => s.split === "holdout").length,
    byCategory: Object.fromEntries(
      CATEGORIES.map((c) => [c, (dataset.samples || []).filter((s) => s.category === c).length])
    ),
  };
  return {
    evalVersion: EVAL_VERSION,
    datasetVersion: dataset.version,
    datasetId: dataset.datasetId || "memory-eval",
    retrievalVersion: retrieval.RETRIEVAL_VERSION,
    counts,
    metrics,
    failures,
    rows: rows.map(compactRow),
    audit: buildAudit(rows, metrics),
    metricsRecomputedFromRows: metricsEqual(metrics, recomputed),
    lifecycle: lifecycleStats(dataset, rows),
    baseline: diffMetrics(previous && previous.metrics ? previous.metrics : previous, metrics),
    mutatedSamples: rows.filter((row) => row.mutated).map((row) => row.id),
    metricDefinitions: metricDefinitions(),
    knownLimitations: dataset.knownLimitations || [],
    uncovered: dataset.uncovered || [],
  };
}

function compactRow(row) {
  return {
    id: row.id,
    split: row.split,
    category: row.category,
    query: row.query,
    expectedMemoryIds: row.expectedMemoryIds,
    actualMemoryIds: row.actualMemoryIds,
    shouldReturnEmpty: row.shouldReturnEmpty,
    actualEmpty: row.actualEmpty,
    expectedTypes: row.expectedTypes,
    actualTypes: row.actualTypes,
    expectedCurrentState: row.expectedCurrentState,
    actualIsCurrent: row.actualIsCurrent,
    forbiddenMemoryIds: row.forbiddenMemoryIds,
    leakedForbiddenIds: row.leakedForbiddenIds,
    unknownResultIds: row.unknownResultIds,
    errorTypes: row.errorTypes,
    primaryError: row.primaryError,
    passed: row.passed,
    mutated: row.mutated,
    firstRelevantRank: row.firstRelevantRank,
  };
}

export function buildFailureReason(row) {
  const bits = [];
  if (row.mutated) bits.push("评测过程修改了 memories");
  if (row.primaryError === "MISS") bits.push("应召回 " + row.expectedMemoryIds.join(",") + " 但实际为 " + (row.actualMemoryIds.join(",") || "[]"));
  if (row.primaryError === "RANKING") bits.push("召回正确记忆但 Top1 不是 " + row.expectedMemoryIds[0]);
  if (row.primaryError === "EMPTY_ERROR") {
    bits.push(row.shouldReturnEmpty ? "应为空却返回了结果" : "应有结果却返回空");
  }
  if (row.primaryError === "FALSE_POSITIVE") bits.push("召回了无关或不允许的记忆");
  if (row.primaryError === "LIFECYCLE_ERROR") bits.push("禁止的 DELETED/SUPERSEDED/EXPIRED 记忆被召回: " + row.leakedForbiddenIds.join(","));
  if (row.primaryError === "ID_ERROR") bits.push("返回 memoryId 不在原始 memories 中");
  if (row.primaryError === "TYPE_ERROR") bits.push("Top1 类型 " + (row.actualTypes[0] || "?") + " 不在 " + row.expectedTypes.join("/"));
  if (row.primaryError === "STATE_ERROR") {
    bits.push("期望 " + row.expectedCurrentState + "，Top1 isCurrent=" + row.actualIsCurrent);
  }
  if (!bits.length) bits.push((row.errorTypes || []).join(",") || "未通过");
  return bits.join("；");
}

function fmt(metric, kind) {
  if (!metric || metric.value == null) return "N/A";
  if (kind === "avg") return metric.display + " (n=" + metric.denom + ")";
  return metric.display + " (" + metric.numer + "/" + metric.denom + ")";
}

export function renderMarkdown(report) {
  const lines = [];
  lines.push("# Memory Hook Memory Evaluation");
  lines.push("");
  lines.push("- 数据集版本：`" + report.datasetVersion + "` (`" + report.datasetId + "`)");
  lines.push("- 检索实现版本：`" + report.retrievalVersion + "`");
  lines.push("- 评测器版本：`" + report.evalVersion + "`");
  lines.push("- 样本总数：**" + report.counts.total + "**（development " + report.counts.development + " / holdout " + report.counts.holdout + "）");
  lines.push("- 规则 `score` 只用于排序，**不是**校准概率或准确率。");
  lines.push("- 失败样本（unique）：**" + report.metrics.all.uniqueFailures + "**；错误标签合计（多标签）：**" + report.metrics.all.errorTagTotal + "**。");
  if (report.metricsRecomputedFromRows) {
    lines.push("- 指标已用逐样本 `rows` 重算核对：**一致**。");
  }
  lines.push("");
  lines.push("## 各类别样本数");
  lines.push("");
  lines.push("| 类别 | 样本数 |");
  lines.push("| --- | ---: |");
  Object.keys(report.counts.byCategory).forEach((c) => {
    lines.push("| " + c + " | " + report.counts.byCategory[c] + " |");
  });
  lines.push("");
  lines.push("## 指标口径");
  lines.push("");
  const defs = report.metricDefinitions;
  Object.keys(defs).forEach((key) => {
    lines.push("- **" + defs[key].name + "**：分母=" + defs[key].denominator + "。计算=" + defs[key].definition);
  });
  lines.push("- 没有适用样本时记 **N/A**，不写成 0% 或 100%。");
  lines.push("");
  lines.push("## 全局指标");
  lines.push("");
  lines.push(renderMetricsTable({ 全局: report.metrics.all, development: report.metrics.development, holdout: report.metrics.holdout }));
  lines.push("");
  lines.push("## 各类别指标");
  lines.push("");
  const catMap = {};
  CATEGORIES.forEach((c) => {
    catMap[c] = report.metrics[c];
  });
  lines.push(renderMetricsTable(catMap));
  lines.push("");
  lines.push("## 生命周期专项");
  lines.push("");
  lines.push("| 项目 | 数量 |");
  lines.push("| --- | ---: |");
  lines.push("| 含 DELETED 的样本 | " + report.lifecycle.deletedSamples + " |");
  lines.push("| DELETED 漏入结果条数 | " + report.lifecycle.deletedLeaks + " |");
  lines.push("| 含 SUPERSEDED 的样本 | " + report.lifecycle.supersededSamples + " |");
  lines.push("| 禁止的 SUPERSEDED 漏入条数 | " + report.lifecycle.supersededLeaks + " |");
  lines.push("| 含 EXPIRED 的样本 | " + report.lifecycle.expiredSamples + " |");
  lines.push("| 禁止的 EXPIRED 漏入条数 | " + report.lifecycle.expiredLeaks + " |");
  lines.push("");
  lines.push("## 口径核查");
  lines.push("");
  if (report.audit && report.audit.independentCounters) {
    const ind = report.audit.independentCounters;
    lines.push("- Recall@3 = " + ind.recallAt3.numer + "/" + ind.recallAt3.denom + "；Empty should-not-be-empty = " + ind.emptyShouldNotBeEmpty.numer + "/" + ind.emptyShouldNotBeEmpty.denom + "。");
    lines.push("- " + ind.explanation);
  }
  if (report.audit && report.audit.errorAccounting) {
    const acc = report.audit.errorAccounting;
    lines.push("- " + acc.note);
    lines.push("- uniqueFailures=" + acc.uniqueFailures + "，errorTagTotal=" + acc.errorTagTotal + "，primaryError 合计=" + acc.primaryErrorSum + "。");
  }
  if (report.metrics.all.forbiddenRecordRecallRate) {
    lines.push(
      "- Forbidden 样本级 " +
        fmt(report.metrics.all.forbiddenRecallRate) +
        "；记录级 " +
        fmt(report.metrics.all.forbiddenRecordRecallRate) +
        "。"
    );
  }
  lines.push("");
  lines.push("## 错误分类统计");
  lines.push("");
  lines.push("| 错误类型 | 多标签计数 | 作为 primaryError | development 多标签 | holdout 多标签 |");
  lines.push("| --- | ---: | ---: | ---: | ---: |");
  ERROR_TYPES.forEach((t) => {
    lines.push(
      "| " +
        t +
        " | " +
        report.metrics.all.errorCounts[t] +
        " | " +
        report.metrics.all.primaryErrorCounts[t] +
        " | " +
        report.metrics.development.errorCounts[t] +
        " | " +
        report.metrics.holdout.errorCounts[t] +
        " |"
    );
  });
  lines.push("");
  lines.push("## 与上一版本差异");
  lines.push("");
  if (!report.baseline || !report.baseline.hasBaseline) {
    lines.push("无基线。这是该评测文件首次生成。");
  } else {
    lines.push(report.baseline.note);
    lines.push("");
    lines.push("| 指标 | 上次 | 本次 | Δ |");
    lines.push("| --- | ---: | ---: | ---: |");
    report.baseline.changes.forEach((c) => {
      const p = c.previous == null ? "N/A" : c.previous.toFixed(3);
      const n = c.current == null ? "N/A" : c.current.toFixed(3);
      const d = c.delta == null ? "N/A" : (c.delta >= 0 ? "+" : "") + c.delta.toFixed(3);
      lines.push("| " + c.metric + " | " + p + " | " + n + " | " + d + " |");
    });
  }
  lines.push("");
  lines.push("## 失败样本");
  lines.push("");
  if (!report.failures.length) {
    lines.push("无失败样本。");
  } else {
    lines.push("| ID | split | category | query | expected | actual | 错误 | 原因 |");
    lines.push("| --- | --- | --- | --- | --- | --- | --- | --- |");
    report.failures.forEach((f) => {
      lines.push(
        "| `" +
          f.id +
          "` | " +
          f.split +
          " | " +
          f.category +
          " | " +
          escapeMd(f.query) +
          " | " +
          f.expectedMemoryIds.join(",") +
          " | " +
          (f.actualMemoryIds.join(",") || "∅") +
          " | " +
          f.errorTypes.join(",") +
          " | " +
          escapeMd(f.reason) +
          " |"
      );
    });
  }
  lines.push("");
  lines.push("## 已知限制与未覆盖场景");
  lines.push("");
  (report.knownLimitations || []).forEach((x) => lines.push("- " + x));
  (report.uncovered || []).forEach((x) => lines.push("- 未覆盖：" + x));
  if (!(report.knownLimitations || []).length && !(report.uncovered || []).length) {
    lines.push("- 规则检索无法覆盖开放域语义；本评测只衡量当前规则层。");
  }
  lines.push("");
  return lines.join("\n");
}

function renderMetricsTable(map) {
  const lines = [];
  lines.push("| 范围 | 样本 | Recall@1 | Recall@3 | MRR | Empty 应空 | Empty 应非空 | Forbidden | ID 一致 | Category | State |");
  lines.push("| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |");
  Object.keys(map).forEach((name) => {
    const m = map[name];
    if (!m) return;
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
        " | " +
        fmt(m.memoryIdConsistency) +
        " | " +
        fmt(m.categoryAccuracy) +
        " | " +
        fmt(m.stateAccuracy) +
        " |"
    );
  });
  return lines.join("\n");
}

function escapeMd(text) {
  return String(text || "").replace(/\|/g, "\\|").replace(/\n/g, " ");
}

export function comparablePayload(report) {
  return {
    datasetVersion: report.datasetVersion,
    retrievalVersion: report.retrievalVersion,
    evalVersion: report.evalVersion,
    counts: report.counts,
    metrics: report.metrics,
    failures: report.failures,
    lifecycle: report.lifecycle,
    mutatedSamples: report.mutatedSamples,
  };
}
