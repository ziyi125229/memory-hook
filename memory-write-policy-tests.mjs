import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const htmlPath = path.join(__dirname, "memory-plugin-demo.html");
const html = fs.readFileSync(htmlPath, "utf8");
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];

const store = {};
globalThis.localStorage = {
  getItem: (k) => store[k] ?? null,
  setItem: (k, v) => {
    store[k] = String(v);
  },
};

const threadChildren = [];
function el(extra = {}) {
  return {
    addEventListener() {},
    innerHTML: "",
    textContent: "",
    value: "",
    style: {},
    disabled: false,
    hidden: false,
    classList: { add() {}, remove() {}, toggle() {} },
    title: "",
    scrollIntoView() {},
    closest() {
      return null;
    },
    appendChild(child) {
      threadChildren.push(child);
    },
    remove() {},
    parentNode: { removeChild() {} },
    focus() {},
    setSelectionRange() {},
    getAttribute() {
      return null;
    },
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    getBoundingClientRect() {
      return { width: 900, height: 520, left: 0, top: 0 };
    },
    ...extra,
  };
}
const els = {};
globalThis.document = {
  getElementById(id) {
    if (!els[id]) {
      els[id] = el(id === "thread" ? { children: threadChildren } : {});
      if (id === "thread") {
        els[id].appendChild = (child) => {
          threadChildren.push(child);
        };
      }
    }
    return els[id];
  },
  createElement(tag) {
    return el({ tagName: tag });
  },
  documentElement: { style: { setProperty() {} } },
};
globalThis.window = globalThis;
globalThis.SpeechRecognition = undefined;
globalThis.webkitSpeechRecognition = undefined;

function loadIife(rel) {
  eval(fs.readFileSync(path.join(__dirname, rel), "utf8"));
}
loadIife("js/memory-schema.js");
loadIife("js/memory-write-policy.js");
loadIife("js/memory-retrieval.js");

eval(
  script +
    `\n;globalThis.MH = {
  parseMemories,
  retrieve,
  resolveStates,
  sameEntity,
  parseEntity,
  captureWithPolicy,
  get memories() { return memories; },
  reset() {
    memories.length = 0;
    currentState = {};
    store["memory-hook-v16"] = JSON.stringify([]);
    store["memory-hook-v2-decisions"] = JSON.stringify([]);
    if (globalThis.MemoryHookWritePolicy) globalThis.MemoryHookWritePolicy.resetLogs();
    threadChildren.length = 0;
    document.getElementById("memory").value = "";
  },
  record(text) {
    const list = parseMemories(text);
    list.forEach((memory) => memories.unshift(memory));
    resolveStates();
    return JSON.parse(JSON.stringify(list));
  },
  ask(q) {
    const r = retrieve(q);
    return { answer: (typeof composeQueryResponse === "function" ? composeQueryResponse(r).answer : "") || "", current: r.current, intent: r.intent };
  },
};`
);

const Schema = globalThis.MemoryHookSchema;
const Policy = globalThis.MemoryHookWritePolicy;

function wait() {
  const t = Date.now() + 3;
  while (Date.now() < t) {}
}

function active(list) {
  return (list || []).filter((m) => m.memoryStatus === "ACTIVE" && !m.deleted);
}

function byType(list, type) {
  return active(list).filter((m) => m.memoryType === type);
}

function capture(text, options) {
  wait();
  return MH.captureWithPolicy(text, MH.parseMemories(text), options);
}

function captureFixed(text, ts) {
  const parsed = MH.parseMemories(text);
  parsed.forEach((p) => {
    p.timestamp = ts;
  });
  return MH.captureWithPolicy(text, parsed, { now: ts });
}

function contentCleared(m) {
  return (
    m &&
    m.memoryStatus === "DELETED" &&
    m.content === "" &&
    m.originalText === "" &&
    !m.subject &&
    !m.predicate &&
    !m.object &&
    (m.objectValue == null) &&
    Array.isArray(m.tags) &&
    m.tags.length === 0 &&
    !m.location &&
    !m.person
  );
}

function seedPolicy(texts) {
  MH.reset();
  const outcomes = [];
  for (const t of texts) outcomes.push(capture(t));
  return outcomes;
}

const results = [];

function check(id, pass, detail) {
  results.push({ id, pass: Boolean(pass), detail: detail || "" });
}

function expectAction(id, outcome, action, extraPass, detail) {
  const primary = outcome.primary || (outcome.decisions && outcome.decisions[0]);
  const ok = primary && primary.action === action && primary.ruleId && primary.reason && primary.policyVersion === "2.1.0";
  check(id, ok && (extraPass == null ? true : extraPass), detail || JSON.stringify(primary));
}

// ---------- Schema compatibility ----------
{
  const legacy = {
    id: "old_key",
    type: "location",
    object: "钥匙",
    location: { raw: "茶几", hierarchy: ["茶几"], vague: false },
    event: "place",
    status: "stored",
    timestamp: "2024-01-01T00:00:00.000Z",
    originalText: "钥匙放茶几。",
    isCurrent: true,
    confidence: 0.92,
    source: "rule",
  };
  const n = Schema.normalizeMemory(legacy);
  const view = Schema.toUnifiedView(n);
  check(
    "S1-legacy-location-maps-to-STATE",
    n.type === "location" &&
      n.memoryType === "STATE" &&
      n.memoryStatus === "ACTIVE" &&
      n.object === "钥匙" &&
      view.type === "STATE" &&
      view.status === "ACTIVE" &&
      view.source.kind === "USER_EXPLICIT" &&
      n.confidence === 0.92
  );
}

{
  const broken = {
    type: "mystery",
    timestamp: "not-a-date",
    confidence: 4,
    originalText: "???",
  };
  const n = Schema.normalizeMemory(broken);
  check(
    "S2-invalid-fields-get-defaults",
    n.memoryType === "EPISODIC" &&
      n.memoryStatus === "ACTIVE" &&
      n.confidence === 1 &&
      Schema.isValidIso(n.createdAt) &&
      Array.isArray(n.tags)
  );
}

{
  const missing = { object: "钱包", event: "place", location: { raw: "玄关柜", hierarchy: ["玄关柜"] } };
  const n = Schema.normalizeMemory(missing);
  check(
    "S3-missing-id-and-type",
    typeof n.id === "string" &&
      n.id.length > 0 &&
      n.memoryType === "STATE" &&
      n.content.includes("钱包") === false &&
      n.subject === "钱包"
  );
}

{
  const task = Schema.normalizeMemory({
    type: "task",
    memoryType: "TASK",
    object: "周会",
    subject: "周会",
    validUntil: "2001-01-01T00:00:00.000Z",
    originalText: "周一开周会",
    confidence: 0.8,
  });
  check("S4-expired-task-on-normalize", task.memoryStatus === "EXPIRED" && task.memoryType === "TASK");
}

{
  const raw = Schema.normalizeStore([
    { type: "lending", object: "充电宝", person: "小王", event: "lend", status: "lent", confidence: 0.93, originalText: "借给小王" },
  ]);
  const json = JSON.parse(JSON.stringify(raw));
  const again = Schema.normalizeStore(json);
  check(
    "S5-persist-roundtrip",
    again[0].memoryType === "STATE" && again[0].object === "充电宝" && again[0].person === "小王" && again[0].type === "lending"
  );
}

{
  const n = Schema.normalizeMemory({ confidence: -2, uncertain: true });
  check("S6-confidence-clamped", n.confidence === 0);
}

// ---------- Required write-policy scenes 1-12 ----------
{
  MH.reset();
  const out = capture("我以后都喝美式咖啡");
  const mems = byType(MH.memories, "PROFILE");
  expectAction(
    "P01-stable-preference-WRITE",
    out,
    "WRITE",
    mems.length === 1 && mems[0].memoryType === "PROFILE" && /美式/.test(String(mems[0].object || mems[0].objectValue)),
    JSON.stringify({ action: out.primary && out.primary.action, mem: mems[0] })
  );
}

{
  MH.reset();
  const out = capture("记住这个项目叫 Memory Hook");
  const mems = byType(MH.memories, "PROFILE");
  expectAction(
    "P02-remember-project-WRITE",
    out,
    "WRITE",
    mems.length === 1 &&
      mems[0].predicate === "named" &&
      /Memory Hook/i.test(String(mems[0].objectValue || mems[0].object)),
    JSON.stringify(mems[0])
  );
}

{
  MH.reset();
  const before = MH.memories.length;
  const out = capture("帮我把这段话翻译成英文：今天天气很好");
  expectAction(
    "P03-translate-IGNORE",
    out,
    "IGNORE",
    MH.memories.length === before && out.primary.ruleId === "ignore-translate"
  );
}

{
  MH.reset();
  const out = capture("这次去日本想吃拉面");
  const profiles = byType(MH.memories, "PROFILE");
  expectAction(
    "P04-oneoff-travel-not-PROFILE",
    out,
    "IGNORE",
    profiles.length === 0 && out.primary.ruleId === "profile-oneoff-ignore"
  );
}

{
  seedPolicy(["我喜欢喝美式"]);
  const beforeId = byType(MH.memories, "PROFILE")[0].id;
  const out = capture("我现在喜欢喝拿铁，不喝美式了");
  const activePrefs = byType(MH.memories, "PROFILE");
  const superseded = MH.memories.filter((m) => m.memoryStatus === "SUPERSEDED");
  expectAction(
    "P05-correct-preference-UPDATE",
    out,
    "UPDATE",
    out.primary.targetMemoryId === beforeId &&
      activePrefs.length === 1 &&
      /拿铁/.test(String(activePrefs[0].object || activePrefs[0].objectValue)) &&
      superseded.length === 1,
    JSON.stringify({ primary: out.primary, active: activePrefs[0], superseded: superseded[0] && superseded[0].id })
  );
}

{
  seedPolicy(["我喜欢喝美式", "开会时我喜欢简洁"]);
  const out = capture("不对，改一下");
  expectAction(
    "P06-unclear-correction-CLARIFY",
    out,
    "CLARIFY",
    active(MH.memories).length >= 2 && !out.results.some((r) => r.memory && r.action === "UPDATE")
  );
}

{
  MH.reset();
  capture("钥匙放在茶几上。");
  wait();
  const prev = MH.memories.find((m) => m.object === "钥匙" && m.isCurrent);
  const out = capture("我把钥匙放到玄关柜了。");
  MH.resolveStates();
  const current = MH.ask("我的钥匙在哪？");
  expectAction(
    "P07-item-state-UPDATE",
    out,
    "UPDATE",
    out.primary.targetMemoryId === prev.id &&
      /玄关柜/.test(current.answer) &&
      !/茶几/.test(current.answer) &&
      MH.memories.filter((m) => m.object === "钥匙" && isStored(m)).length >= 2,
    current.answer
  );
}

function isStored(m) {
  return m.memoryStatus !== "DELETED" && !m.deleted;
}

{
  seedPolicy(["我喜欢喝美式"]);
  const before = MH.memories.map((m) => m.id).join(",");
  const out = capture("把那个改一下");
  expectAction("P08-vague-deixis-CLARIFY", out, "CLARIFY", MH.memories.map((m) => m.id).join(",") === before);
}

{
  MH.reset();
  capture("开会时我喜欢简洁");
  wait();
  capture("写周报时我喜欢详细");
  const prefs = byType(MH.memories, "PROFILE");
  const scopes = prefs.map((m) => (m.tags || []).join(","));
  check(
    "P09-scoped-preferences-coexist",
    prefs.length === 2 &&
      prefs.some((m) => /简洁/.test(String(m.object))) &&
      prefs.some((m) => /详细/.test(String(m.object))) &&
      scopes.some((s) => /开会/.test(s)) &&
      scopes.some((s) => /写周报/.test(s)),
    JSON.stringify(prefs.map((m) => ({ o: m.object, tags: m.tags })))
  );
}

{
  seedPolicy(["提醒我周三开周会"]);
  const task = byType(MH.memories, "TASK")[0];
  const out = capture("周会改到周五");
  const updated = MH.memories.find((m) => m.id === task.id);
  expectAction(
    "P10-task-date-UPDATE",
    out,
    "UPDATE",
    out.primary.targetMemoryId === task.id &&
      updated &&
      /周五/.test(String(updated.objectValue || updated.object || updated.content)),
    JSON.stringify(updated)
  );
}

{
  seedPolicy(["我喜欢喝美式"]);
  const before = byType(MH.memories, "PROFILE").length;
  const out = capture("我喜欢喝美式咖啡");
  expectAction(
    "P11-duplicate-preference-IGNORE",
    out,
    "IGNORE",
    byType(MH.memories, "PROFILE").length === before && out.primary.ruleId === "profile-duplicate"
  );
}

{
  seedPolicy(["我喜欢喝美式"]);
  const target = byType(MH.memories, "PROFILE")[0];
  const out = capture("删除关于美式的记忆");
  const deleted = MH.memories.find((m) => m.id === target.id);
  check(
    "P12-explicit-delete",
    out.flow === "delete" &&
      out.primary.action === "DELETE" &&
      deleted &&
      deleted.memoryStatus === "DELETED" &&
      deleted.originalText === "" &&
      byType(MH.memories, "PROFILE").length === 0,
    JSON.stringify({ flow: out.flow, action: out.primary && out.primary.action, status: deleted && deleted.memoryStatus })
  );
}

// ---------- Types, invalid input, ambiguity, conflict, retract ----------
{
  MH.reset();
  check("T1-empty-input-IGNORE", capture("   ").primary.action === "IGNORE" && capture("   ").primary.ruleId === "invalid-input");
}

{
  MH.reset();
  capture("提醒我周五交周报");
  check("T2-task-WRITE", byType(MH.memories, "TASK").length === 1 && capture("钥匙放茶几。").primary.memoryType === "STATE");
}

{
  MH.reset();
  const out = capture("我把红色钥匙放在客厅茶几下面第二个抽屉里了。");
  check("T3-episodic-state-keeps-legacy-fields", out.primary.action === "WRITE" && MH.memories[0].type === "location" && MH.memories[0].location && MH.memories[0].memoryType === "STATE");
}

{
  MH.reset();
  capture("黑色钥匙放书桌。");
  wait();
  capture("红色钥匙放茶几。");
  const out = capture("钥匙放到玄关柜。");
  const still = MH.ask("红色钥匙在哪？");
  check(
    "T4-similar-candidates-no-random-update",
    out.primary.action === "CLARIFY" ||
      (/玄关柜/.test(MH.ask("钥匙在哪？").answer) === false && /茶几/.test(still.answer)),
    JSON.stringify({ action: out.primary.action, red: still.answer, rule: out.primary.ruleId })
  );
}

{
  seedPolicy(["我喜欢喝美式"]);
  const out = capture("刚才说错了，不是美式是拿铁");
  const prefs = byType(MH.memories, "PROFILE");
  check(
    "T5-retract-UPDATE",
    out.primary.action === "UPDATE" && prefs.length === 1 && /拿铁/.test(String(prefs[0].object || prefs[0].objectValue)),
    JSON.stringify(out.primary)
  );
}

{
  const past = Schema.normalizeMemory({
    id: "task_old",
    type: "task",
    memoryType: "TASK",
    memoryStatus: "ACTIVE",
    object: "周会",
    subject: "周会",
    objectValue: "周一",
    predicate: "scheduled_on",
    content: "周一会",
    originalText: "周一会",
    validUntil: "2000-01-01T00:00:00.000Z",
    confidence: 0.8,
    tags: [],
  });
  MH.reset();
  MH.memories.unshift(past);
  const normalized = Schema.normalizeMemory(MH.memories[0]);
  MH.memories[0] = normalized;
  check("T6-expired-task-status", MH.memories[0].memoryStatus === "EXPIRED");
}

{
  MH.reset();
  capture("提醒我周三开周会");
  wait();
  capture("周会改到周五");
  const logs = Policy.getLogs();
  check(
    "T7-decision-logs",
    logs.length >= 2 &&
      logs.every((l) => l.ruleId && l.reason && l.policyVersion === "2.1.0" && l.createdAt) &&
      logs.some((l) => l.action === "UPDATE") &&
      logs.every((l) => !/密码|身份证号/.test(JSON.stringify(l))),
    JSON.stringify(logs.map((l) => ({ a: l.action, r: l.ruleId })))
  );
}

{
  MH.reset();
  capture("我喜欢喝美式");
  persistRoundtrip();
  const loaded = Schema.normalizeStore(JSON.parse(store["memory-hook-v16"]));
  check("T8-reload-after-persist", loaded[0].memoryType === "PROFILE" && /美式/.test(String(loaded[0].object)));
}

function persistRoundtrip() {
  store["memory-hook-v16"] = JSON.stringify(MH.memories);
}

{
  MH.reset();
  capture("充电宝借给小王了");
  const g = MH.ask("充电宝现在在哪？");
  check("R1-lending-via-policy", /借给小王/.test(g.answer.replace(/\s/g, "")) && MH.memories[0].event === "lend");
}

{
  MH.reset();
  capture("充电宝借给小王了");
  wait();
  capture("小王把充电宝还给我了，我放在书桌上。");
  const g = MH.ask("充电宝现在在哪？");
  check("R2-return-via-policy", /书桌/.test(g.answer) && !/小王/.test(g.answer), g.answer);
}

{
  MH.reset();
  capture("护照被妈妈拿走了");
  const g = MH.ask("我的护照在哪？");
  check("R3-possession-via-policy", /妈妈/.test(g.answer) && MH.memories[0].event === "possession_transfer", g.answer);
}

{
  MH.reset();
  capture("钥匙放茶几。");
  wait();
  capture("我把钥匙拿到玄关柜了。");
  const cur = MH.ask("我的钥匙在哪？");
  const hist = MH.ask("我的钥匙以前放在哪？");
  check(
    "R4-current-history-compatible",
    /玄关柜/.test(cur.answer) && /以前/.test(hist.answer) && /茶几/.test(hist.answer),
    `cur=${cur.answer} hist=${hist.answer}`
  );
}

{
  MH.reset();
  capture("黑色钥匙放书桌。");
  wait();
  capture("红色钥匙放茶几。");
  const g = MH.ask("钥匙在哪？");
  check("R5-entity-disambiguation", /多个可能的物品/.test(g.answer), g.answer);
}

{
  MH.reset();
  const out = capture("我把它放到电视柜里面了。");
  check(
    "R6-uncertain-does-not-write-state",
    out.primary.action === "CLARIFY" && !MH.memories.some((m) => m.isCurrent && m.memoryType === "STATE")
  );
}

{
  MH.reset();
  capture("钥匙放茶几。");
  wait();
  const dup = capture("钥匙放茶几。");
  check("R7-duplicate-state-IGNORE", dup.primary.action === "IGNORE" && dup.primary.ruleId === "state-duplicate");
}

{
  MH.reset();
  capture("我喜欢喝美式");
  const id = MH.memories[0].id;
  const result = globalThis.deleteMemoryById
    ? globalThis.deleteMemoryById(id)
    : Policy.executeMemoryDecision(
        {
          id: "d_test",
          action: "DELETE",
          flow: "delete",
          targetMemoryId: id,
          ruleId: "delete-ui",
          reason: "test",
          policyVersion: "2.0.0",
          createdAt: new Date().toISOString(),
          inputDigest: "x",
          inputPreview: "ui:delete",
        },
        null,
        MH.memories,
        { targets: [MH.memories[0]] }
      );
  MH.resolveStates();
  check(
    "R8-delete-is-not-hide-only",
    result.deletedIds &&
      result.deletedIds.includes(id) &&
      MH.memories.some((m) => m.id === id && m.memoryStatus === "DELETED") &&
      byType(MH.memories, "PROFILE").length === 0
  );
}

{
  MH.reset();
  capture("开会时我喜欢简洁");
  const view = Schema.toUnifiedView(MH.memories[0]);
  check(
    "R9-unified-view-shape",
    view.type === "PROFILE" &&
      view.status === "ACTIVE" &&
      typeof view.confidence === "number" &&
      view.confidence <= 1 &&
      view.confidence >= 0 &&
      Array.isArray(view.tags) &&
      view.source &&
      view.source.kind
  );
}

{
  MH.reset();
  const out = capture("钥匙和钱包都放在玄关柜上。");
  const writes = out.decisions.filter((d) => d.action === "WRITE");
  check(
    "R10-split-objects-two-STATE",
    writes.length === 2 &&
      MH.memories.filter((m) => m.memoryType === "STATE" && m.memoryStatus === "ACTIVE").length === 2,
    JSON.stringify(out.decisions.map((d) => d.action))
  );
}

{
  MH.reset();
  capture("我喜欢喝美式");
  const target = MH.memories[0];
  const writeLog = Policy.getLogs().find((l) => l.action === "WRITE");
  capture("删除关于美式的记忆");
  const logsAfterDelete = Policy.getLogs();
  const writeAfter = logsAfterDelete.find((l) => l.id === (writeLog && writeLog.id));
  const deleteLogs = logsAfterDelete.filter((l) => l.action === "DELETE");
  check(
    "R11-logs-redact-on-delete",
    writeLog &&
      writeLog.candidateMemoryId === target.id &&
      writeAfter &&
      writeAfter.redacted === true &&
      !/美式/.test(JSON.stringify(writeAfter)) &&
      deleteLogs.length === 1 &&
      !/美式/.test(JSON.stringify(deleteLogs[0])),
    JSON.stringify({ writeAfter, deleteLogs })
  );
}

{
  MH.reset();
  capture("我喜欢喝美式");
  const id = MH.memories[0].id;
  capture("删除关于美式的记忆");
  const mem = MH.memories.find((m) => m.id === id);
  const persisted = JSON.parse(store["memory-hook-v16"]).find((m) => m.id === id);
  const reloaded = Schema.normalizeStore(JSON.parse(store["memory-hook-v16"])).find((m) => m.id === id);
  check(
    "V21-delete-clears-content-and-survives-reload",
    contentCleared(mem) && contentCleared(persisted) && contentCleared(reloaded),
    JSON.stringify({ mem, persisted, reloaded })
  );
}

{
  MH.reset();
  const ign = capture("帮我把这段话翻译成英文：身份证号110101199001011234");
  const logs = Policy.getLogs();
  const persistedLogs = JSON.parse(store["memory-hook-v2-decisions"] || "[]");
  const blob = JSON.stringify(logs) + JSON.stringify(persistedLogs) + JSON.stringify(MH.memories);
  check(
    "V21-ignore-log-no-id-number",
    ign.primary.action === "IGNORE" &&
      !/110101199001011234/.test(blob) &&
      logs.every((l) => !l.inputPreview),
    blob.slice(0, 400)
  );
}

{
  MH.reset();
  capture("我喜欢喝美式");
  const writeLog = Policy.getLogs().find((l) => l.action === "WRITE");
  check(
    "V21-write-log-links-memory-id",
    writeLog && writeLog.candidateMemoryId === MH.memories[0].id && !writeLog.inputPreview
  );
}

{
  MH.reset();
  const first = capture("提醒我周三开周会");
  const second = capture("提醒我周三开周会");
  const tasks = MH.memories.filter((m) => m.memoryType === "TASK" && m.memoryStatus === "ACTIVE");
  const persisted = JSON.parse(store["memory-hook-v16"]).filter((m) => m.memoryType === "TASK" && m.memoryStatus === "ACTIVE");
  check(
    "V21-task-duplicate-ignore",
    first.primary.action === "WRITE" &&
      second.primary.action === "IGNORE" &&
      second.primary.ruleId === "task-duplicate" &&
      tasks.length === 1 &&
      persisted.length === 1,
    JSON.stringify({ first: first.primary.action, second: second.primary, tasks: tasks.length })
  );
}

{
  MH.reset();
  capture("提醒我周三开周会");
  const id = byType(MH.memories, "TASK")[0].id;
  const out = capture("提醒我周五开周会");
  const tasks = MH.memories.filter((m) => m.memoryType === "TASK" && m.memoryStatus === "ACTIVE");
  const persisted = JSON.parse(store["memory-hook-v16"]).find((m) => m.id === id);
  check(
    "V21-task-date-change-update",
    out.primary.action === "UPDATE" &&
      out.primary.targetMemoryId === id &&
      tasks.length === 1 &&
      /周五/.test(String(persisted.due || persisted.objectValue)) &&
      persisted.id === id,
    JSON.stringify({ action: out.primary.action, tasks, persisted })
  );
}

{
  MH.reset();
  capture("提醒我周三开周会");
  capture("提醒我周三给客户打电话");
  const tasks = MH.memories.filter((m) => m.memoryType === "TASK" && m.memoryStatus === "ACTIVE");
  check(
    "V21-different-tasks-not-merged",
    tasks.length === 2 &&
      tasks.some((m) => /周会/.test(String(m.subject))) &&
      tasks.some((m) => /客户/.test(String(m.subject + m.object + m.content))),
    JSON.stringify(tasks.map((m) => ({ sub: m.subject, due: m.due })))
  );
}

{
  MH.reset();
  capture("钥匙放在茶几上。");
  wait();
  capture("我把钥匙放到玄关柜了。");
  const tea = MH.memories.find((m) => m.location && /茶几/.test(m.location.raw || ""));
  const cabinet = MH.memories.find((m) => m.location && /玄关柜/.test(m.location.raw || "") && m.isCurrent);
  const viewOld = Schema.toUnifiedView(tea);
  check(
    "V21-state-lifecycle-superseded",
    tea &&
      tea.isCurrent === false &&
      tea.memoryStatus === "SUPERSEDED" &&
      tea.status === "stored" &&
      cabinet &&
      cabinet.isCurrent === true &&
      cabinet.memoryStatus === "ACTIVE" &&
      viewOld.status === "SUPERSEDED" &&
      viewOld.legacy.status === "stored",
    JSON.stringify({ tea, cabinet, viewOld })
  );
}

{
  MH.reset();
  const ts = "2026-11-01T08:00:00.000Z";
  captureFixed("钥匙放在茶几上。", ts);
  captureFixed("钥匙放在玄关柜。", ts);
  captureFixed("钥匙放在书桌上。", ts);
  const keys = MH.memories.filter((m) => m.object === "钥匙" && m.memoryStatus !== "DELETED");
  const current = keys.filter((m) => m.isCurrent);
  check(
    "V21-same-timestamp-latest-is-current",
    current.length === 1 &&
      /书桌/.test(current[0].location && current[0].location.raw) &&
      keys.filter((m) => m.memoryStatus === "SUPERSEDED").length === 2,
    JSON.stringify(keys.map((m) => ({ cur: m.isCurrent, ms: m.memoryStatus, loc: m.location && m.location.raw, wo: m.writeOrder })))
  );
}

{
  MH.reset();
  const saved = globalThis.MemoryHookWritePolicy;
  globalThis.MemoryHookWritePolicy = undefined;
  const before = MH.memories.length;
  const out = MH.captureWithPolicy("钥匙放在茶几上。", MH.parseMemories("钥匙放在茶几上。"));
  const wrote = MH.memories.length !== before;
  globalThis.MemoryHookWritePolicy = saved;
  check(
    "V21-fail-closed-no-bypass",
    out.flow === "fail-closed" &&
      out.primary &&
      out.primary.ruleId === "policy-unavailable" &&
      !wrote &&
      MH.memories.length === before,
    JSON.stringify({ flow: out.flow, rule: out.primary && out.primary.ruleId, wrote, len: MH.memories.length })
  );
}

{
  seedPolicy(["我喜欢喝美式", "开会时我喜欢简洁"]);
  const out = capture("不对，改一下");
  check(
    "V21-vague-correction-ruleId",
    out.primary.action === "CLARIFY" && out.primary.ruleId === "correction-ambiguous",
    JSON.stringify(out.primary)
  );
}

{
  const orig = {
    type: "location",
    object: "钥匙",
    event: "place",
    status: "stored",
    location: { raw: "茶几", hierarchy: ["茶几"] },
    confidence: 0.92,
    originalText: "x",
    timestamp: "2024-01-01T00:00:00.000Z",
  };
  const view = Schema.toUnifiedView(orig);
  view.legacy.location.raw = "VIEW_MUTATION";
  check("V21-unified-view-deep-copy", orig.location.raw === "茶几");
}

{
  const noid = { object: "钱包", event: "place", location: { raw: "玄关柜" }, originalText: "钱包放玄关柜" };
  const a = Schema.normalizeMemory(noid);
  const b = Schema.normalizeMemory(noid);
  check("V21-normalize-stable-id", a.id === b.id && typeof a.id === "string");
}

results.forEach((c) => {
  console.log(c.id, c.pass ? "PASS" : "FAIL", c.pass ? "" : c.detail || "");
});

const passed = results.filter((c) => c.pass).length;
console.log("POLICY", `${passed}/${results.length}`);
process.exit(passed === results.length ? 0 : 1);
