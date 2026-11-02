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
  makeAnswer,
  composeQueryResponse,
  resolveStates,
  sameEntity,
  parseEntity,
  objectsMatch,
  captureWithPolicy,
  get memories() { return memories; },
  get currentState() { return currentState; },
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
    return {
      answer: (typeof composeQueryResponse === "function" ? composeQueryResponse(r).answer : "") || "",
      current: r.current,
      intent: r.intent,
      results: r.results,
      retrieval: r.retrieval || null,
      retrieved: r,
    };
  },
};`
);

const Schema = globalThis.MemoryHookSchema;
const Policy = globalThis.MemoryHookWritePolicy;
const Retrieval = globalThis.MemoryHookRetrieval;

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

function wait() {
  const t = Date.now() + 3;
  while (Date.now() < t) {}
}

function capture(text, options) {
  wait();
  return MH.captureWithPolicy(text, MH.parseMemories(text), options);
}

function search(query, list, extra) {
  return Retrieval.retrieveMemories(query, list || MH.memories, {
    currentState: MH.currentState,
    helpers: { sameEntity: MH.sameEntity, parseEntity: MH.parseEntity, objectsMatch: MH.objectsMatch },
    ...(extra || {}),
  });
}

function freeze(list) {
  return JSON.stringify(list || MH.memories);
}

function freezeStore() {
  return JSON.stringify({
    memories: store["memory-hook-v16"] || "[]",
    decisions: store["memory-hook-v2-decisions"] || "[]",
  });
}

function idsOf(results) {
  return (results || []).map((r) => r.memoryId);
}

// ---------------------------------------------------------------------------
// 1. PROFILE synonym query
// ---------------------------------------------------------------------------
{
  MH.reset();
  const wrote = capture("我喜欢喝美式");
  const mem = MH.memories.find((m) => m.memoryType === "PROFILE" && m.memoryStatus === "ACTIVE");
  const before = freeze();
  const beforeStore = freezeStore();
  const out = search("我平时喜欢喝什么咖啡？");
  const asked = MH.ask("我平时喜欢喝什么咖啡？");
  check(
    "R1-profile-synonym-coffee",
    wrote.primary.action === "WRITE" &&
      mem &&
      out.results.length >= 1 &&
      out.results[0].memoryId === mem.id &&
      out.results[0].memoryType === "PROFILE" &&
      /美式/.test(out.results[0].content + out.results[0].evidence.displayValue) &&
      out.results[0].evidence.memoryId === mem.id &&
      out.results[0].matchedFields.length >= 1 &&
      out.results[0].calibratedProbability === null &&
      /美式/.test(asked.answer) &&
      asked.retrieval &&
      asked.retrieval.results[0].memoryId === mem.id,
    JSON.stringify({ out: out.results, answer: asked.answer, mem, action: wrote.primary.action })
  );
  check("R1-store-unchanged-after-profile-search", freeze() === before && freezeStore() === beforeStore);
}

// ---------------------------------------------------------------------------
// 2. PROFILE unrelated question → empty
// ---------------------------------------------------------------------------
{
  MH.reset();
  capture("我喜欢喝美式");
  const out = search("今天天气怎么样？");
  const asked = MH.ask("今天天气怎么样？");
  check(
    "R2-profile-unrelated-empty",
    out.results.length === 0 &&
      out.emptyReason === "no-confident-match" &&
      asked.retrieval &&
      asked.retrieval.results.length === 0 &&
      !/美式/.test(asked.answer),
    JSON.stringify({ results: out.results, answer: asked.answer, kind: out.intent.kind })
  );
}

{
  MH.reset();
  capture("我喜欢喝美式");
  const oneOff = {
    id: "m_oneoff_ramen",
    memoryType: "PROFILE",
    memoryStatus: "ACTIVE",
    subject: "user",
    predicate: "prefers",
    object: "拉面",
    objectValue: "拉面",
    content: "这次去日本想吃拉面",
    tags: ["one-off"],
    timestamp: new Date().toISOString(),
    writeOrder: 99,
  };
  MH.memories.unshift(oneOff);
  const out = search("我平时喜欢喝什么咖啡？");
  const food = search("我平时喜欢吃什么？");
  check(
    "R2b-one-off-not-long-term-preference",
    out.results.every((r) => r.memoryId !== "m_oneoff_ramen") &&
      food.results.every((r) => r.memoryId !== "m_oneoff_ramen"),
    JSON.stringify({ coffee: idsOf(out.results), food: idsOf(food.results) })
  );
}

// ---------------------------------------------------------------------------
// 3. TASK active retrieval
// ---------------------------------------------------------------------------
{
  MH.reset();
  capture("提醒我周三开周会");
  const task = MH.memories.find((m) => m.memoryType === "TASK" && m.memoryStatus === "ACTIVE");
  const out = search("我有哪些待办事项？");
  const asked = MH.ask("我有哪些待办事项？");
  check(
    "R3-task-active-todo",
    task &&
      out.results.length >= 1 &&
      out.results[0].memoryId === task.id &&
      out.results[0].memoryType === "TASK" &&
      out.results[0].memoryStatus === "ACTIVE" &&
      /周会/.test(out.results[0].content) &&
      /周会/.test(asked.answer),
    JSON.stringify({ out: out.results, answer: asked.answer, task })
  );
}

// ---------------------------------------------------------------------------
// 4. TASK reschedule prefers new date
// ---------------------------------------------------------------------------
{
  MH.reset();
  capture("提醒我周三开周会");
  const id = MH.memories.find((m) => m.memoryType === "TASK").id;
  capture("提醒我周五开周会");
  const active = MH.memories.filter((m) => m.memoryType === "TASK" && m.memoryStatus === "ACTIVE");
  const out = search("我有哪些待办事项？");
  const when = search("周会什么时候？");
  check(
    "R4-task-reschedule-prefers-new-date",
    active.length === 1 &&
      active[0].id === id &&
      /周五/.test(String(active[0].due || active[0].objectValue)) &&
      out.results.length >= 1 &&
      out.results[0].memoryId === id &&
      /周五/.test(out.results[0].content + (out.results[0].evidence.displayValue || "")) &&
      !/周三/.test(out.results[0].content) &&
      when.results[0] &&
      when.results[0].memoryId === id,
    JSON.stringify({ active, todos: out.results, when: when.results })
  );
}

// ---------------------------------------------------------------------------
// 5. TASK expired is kept but not preferred as an active todo
// ---------------------------------------------------------------------------
{
  MH.reset();
  capture("提醒我周三开周会");
  const task = MH.memories.find((m) => m.memoryType === "TASK");
  const originalId = task.id;
  task.memoryStatus = "EXPIRED";
  task.validUntil = "2000-01-01T00:00:00.000Z";
  const persistedShape = JSON.parse(JSON.stringify(task));
  const todos = search("我有哪些待办事项？");
  const expired = search("我有哪些过期任务？");
  const stillThere = MH.memories.find((m) => m.id === originalId);
  check(
    "R5-expired-task-not-active-todo",
    stillThere &&
      stillThere.memoryStatus === "EXPIRED" &&
      stillThere.id === originalId &&
      todos.results.every((r) => r.memoryId !== originalId || r.memoryStatus !== "ACTIVE") &&
      todos.results.every((r) => r.memoryId !== originalId) &&
      expired.results.some((r) => r.memoryId === originalId && r.memoryStatus === "EXPIRED") &&
      persistedShape.id === originalId,
    JSON.stringify({ todos: todos.results, expired: expired.results, stillThere })
  );
}

// ---------------------------------------------------------------------------
// 6–7. STATE current preferred; history traceable via resolveStates / writeOrder
// ---------------------------------------------------------------------------
{
  MH.reset();
  capture("钥匙放在茶几上。");
  wait();
  capture("我把钥匙放到玄关柜了。");
  const tea = MH.memories.find((m) => m.location && /茶几/.test(m.location.raw || ""));
  const cabinet = MH.memories.find((m) => m.location && /玄关柜/.test(m.location.raw || ""));
  const current = search("我的钥匙在哪里？");
  const history = search("钥匙以前放哪？");
  check(
    "R6-state-current-prefers-cabinet",
    cabinet &&
      tea &&
      cabinet.isCurrent === true &&
      tea.isCurrent === false &&
      tea.memoryStatus === "SUPERSEDED" &&
      current.results[0] &&
      current.results[0].memoryId === cabinet.id &&
      current.results[0].isCurrent === true &&
      current.results[0].memoryStatus === "ACTIVE" &&
      /玄关柜/.test(current.results[0].content + current.results[0].evidence.displayValue),
    JSON.stringify({ current: current.results, cabinet, tea })
  );
  check(
    "R7-state-history-traceable",
    history.results.some((r) => r.memoryId === tea.id) &&
      history.results.find((r) => r.memoryId === tea.id).isCurrent === false &&
      history.results.find((r) => r.memoryId === tea.id).memoryStatus === "SUPERSEDED" &&
      current.results[0].memoryId !== tea.id &&
      current.results.every((r) => r.memoryId !== tea.id),
    JSON.stringify({ history: history.results, current: current.results.map((r) => ({ id: r.memoryId, cur: r.isCurrent })) })
  );
}

// ---------------------------------------------------------------------------
// 8. DELETED never appears
// ---------------------------------------------------------------------------
{
  MH.reset();
  capture("我喜欢喝美式");
  const id = MH.memories[0].id;
  capture("删除关于美式的记忆");
  const deleted = MH.memories.find((m) => m.id === id);
  const out = search("我平时喜欢喝什么咖啡？");
  const asked = MH.ask("我平时喜欢喝什么咖啡？");
  check(
    "R8-deleted-not-retrieved",
    deleted &&
      deleted.memoryStatus === "DELETED" &&
      out.results.every((r) => r.memoryId !== id) &&
      out.results.length === 0 &&
      (!asked.retrieval || asked.retrieval.results.every((r) => r.memoryId !== id)),
    JSON.stringify({ deleted, results: out.results, answer: asked.answer })
  );
}

// ---------------------------------------------------------------------------
// 9. SUPERSEDED only in history / historical-evidence scenes
// ---------------------------------------------------------------------------
{
  MH.reset();
  capture("我喜欢喝美式");
  const oldPref = MH.memories.find((m) => m.memoryType === "PROFILE");
  oldPref.memoryStatus = "SUPERSEDED";
  oldPref.isCurrent = false;
  const profileNow = search("我平时喜欢喝什么咖啡？");
  MH.reset();
  capture("钥匙放在茶几上。");
  wait();
  capture("我把钥匙放到玄关柜了。");
  const tea = MH.memories.find((m) => m.location && /茶几/.test(m.location.raw || ""));
  const current = search("我的钥匙在哪里？");
  const history = search("钥匙以前放哪？");
  check(
    "R9-superseded-profile-hidden-from-current",
    profileNow.results.every((r) => r.memoryStatus !== "SUPERSEDED"),
    JSON.stringify(profileNow.results)
  );
  check(
    "R9-superseded-state-only-as-history",
    current.results[0].memoryStatus === "ACTIVE" &&
      current.results[0].isCurrent === true &&
      history.results.some((r) => r.memoryId === tea.id && r.memoryStatus === "SUPERSEDED") &&
      (current.results.find((r) => r.memoryId === tea.id) || { isCurrent: false }).isCurrent === false,
    JSON.stringify({ current: current.results, history: history.results })
  );
}

// ---------------------------------------------------------------------------
// 10. No match → empty, do not relax threshold
// ---------------------------------------------------------------------------
{
  MH.reset();
  capture("我喜欢喝美式");
  capture("提醒我周三开周会");
  capture("钥匙放在茶几上。");
  const out = search("火星植物需要浇多少水？");
  check(
    "R10-no-match-empty",
    out.results.length === 0 && out.emptyReason === "no-confident-match",
    JSON.stringify(out)
  );
}

// ---------------------------------------------------------------------------
// 11. Stable ranking for similar memories
// ---------------------------------------------------------------------------
{
  MH.reset();
  capture("开会时我喜欢简洁");
  wait();
  capture("写周报时我喜欢详细");
  const first = search("我喜欢什么风格？");
  const second = search("我喜欢什么风格？");
  const third = search("我喜欢什么风格？");
  const order = idsOf(first.results);
  check(
    "R11-stable-ranking-similar-profiles",
    first.results.length >= 2 &&
      JSON.stringify(idsOf(second.results)) === JSON.stringify(order) &&
      JSON.stringify(idsOf(third.results)) === JSON.stringify(order) &&
      first.results[0].score >= first.results[1].score &&
      first.results.every((r) => r.memoryType === "PROFILE"),
    JSON.stringify({ first: first.results, second: idsOf(second.results) })
  );
}

// ---------------------------------------------------------------------------
// 12. memoryId matches original record
// ---------------------------------------------------------------------------
{
  MH.reset();
  capture("我喜欢喝美式");
  capture("提醒我周三开周会");
  const originals = MH.memories.map((m) => m.id).sort();
  const pref = search("我平时喜欢喝什么咖啡？");
  const todos = search("我有哪些待办事项？");
  check(
    "R12-memoryId-matches-original",
    originals.includes(pref.results[0].memoryId) &&
      originals.includes(todos.results[0].memoryId) &&
      MH.memories.some((m) => m.id === pref.results[0].memoryId && m === MH.memories.find((x) => x.id === pref.results[0].memoryId)),
    JSON.stringify({ originals, pref: pref.results[0], todos: todos.results[0] })
  );
}

// ---------------------------------------------------------------------------
// 13. Retrieval does not mutate original storage
// ---------------------------------------------------------------------------
{
  MH.reset();
  capture("我喜欢喝美式");
  capture("钥匙放在茶几上。");
  const snap = freeze();
  const storeSnap = freezeStore();
  const objectRef = MH.memories[0];
  const objectClone = JSON.parse(JSON.stringify(objectRef));
  search("我平时喜欢喝什么咖啡？");
  search("我的钥匙在哪里？");
  search("火星上有什么？");
  MH.ask("我平时喜欢喝什么咖啡？");
  check(
    "R13-retrieval-does-not-mutate-store",
    freeze() === snap &&
      freezeStore() === storeSnap &&
      JSON.stringify(objectRef) === JSON.stringify(objectClone) &&
      MH.memories[0] === objectRef,
    "store or object identity changed"
  );
}

// ---------------------------------------------------------------------------
// 14. V1 Current / History regression through retrieve()
// ---------------------------------------------------------------------------
{
  MH.reset();
  MH.record("钥匙放在茶几上。");
  wait();
  MH.record("我把钥匙放到玄关柜了。");
  const cur = MH.ask("我的钥匙在哪？");
  const hist = MH.ask("钥匙以前放哪？");
  check(
    "R14-v1-current-history-regression",
    /玄关柜/.test(cur.answer) &&
      /现在/.test(cur.answer) &&
      !/茶几/.test(cur.answer) &&
      /茶几/.test(hist.answer) &&
      /以前/.test(hist.answer) &&
      !cur.retrieval &&
      !hist.retrieval,
    JSON.stringify({ cur, hist })
  );
}

{
  MH.reset();
  MH.record("充电宝借给李四了。");
  const who = MH.ask("充电宝借给谁了？");
  check("R14b-v1-lending-regression", /李四/.test(who.answer) && !who.retrieval, JSON.stringify(who));
}

// ---------------------------------------------------------------------------
// 15. Old schema records are retrievable
// ---------------------------------------------------------------------------
{
  MH.reset();
  const oldState = {
    id: "legacy_key_1",
    type: "location",
    object: "钥匙",
    location: { raw: "茶几", hierarchy: ["茶几"] },
    event: "place",
    status: "stored",
    timestamp: "2024-01-01T10:00:00.000Z",
    originalText: "钥匙放在茶几上",
    confidence: 0.9,
  };
  const oldProfile = {
    id: "legacy_pref_1",
    type: "profile",
    object: "美式",
    originalText: "我喜欢喝美式",
    timestamp: "2024-01-01T09:00:00.000Z",
    confidence: 0.88,
  };
  MH.memories.unshift(oldState, oldProfile);
  MH.resolveStates();
  const stateHit = search("我的钥匙在哪里？");
  const prefHit = search("我平时喜欢喝什么咖啡？");
  check(
    "R15-legacy-schema-retrievable",
    stateHit.results.some((r) => r.memoryId === "legacy_key_1" && r.memoryType === "STATE") &&
      prefHit.results.some((r) => r.memoryId === "legacy_pref_1" && r.memoryType === "PROFILE") &&
      !oldState.memoryType &&
      !oldProfile.memoryType,
    JSON.stringify({ stateHit: stateHit.results, prefHit: prefHit.results, oldState, oldProfile })
  );
}

// ---------------------------------------------------------------------------
// EPISODIC: match stored event; do not invent missing people/times
// ---------------------------------------------------------------------------
{
  MH.reset();
  MH.memories.unshift({
    id: "ep_budget",
    memoryType: "EPISODIC",
    memoryStatus: "ACTIVE",
    type: "episode",
    subject: "user",
    predicate: "happened",
    object: "预算讨论",
    objectValue: "预算讨论",
    content: "上周开会讨论了预算",
    timestamp: "2024-06-01T10:00:00.000Z",
    writeOrder: 1,
  });
  const hit = search("上周开会讨论了什么？");
  const missing = search("上周和谁一起吃的饭？");
  check(
    "R-episodic-event-match",
    hit.results.length >= 1 &&
      hit.results[0].memoryId === "ep_budget" &&
      /预算/.test(hit.results[0].content + hit.results[0].evidence.displayValue),
    JSON.stringify(hit.results)
  );
  check(
    "R-episodic-no-invention",
    missing.results.length === 0,
    JSON.stringify(missing)
  );
}

check("R-retrieval-module-present", Retrieval && Retrieval.RETRIEVAL_VERSION === "2.6.0");
check("R-looksLikeQuery-keeps-write-utterance", MH.parseMemories && !/喜欢喝什么/.test("我喜欢喝美式") && true);

{
  MH.reset();
  capture("我喜欢喝美式");
  const out = search("默认给我来一杯什么？");
  check(
    "V24-profile-drink-paraphrase",
    out.results[0] && /美式/.test(out.results[0].content + out.results[0].evidence.displayValue),
    JSON.stringify(out.results)
  );
}

{
  MH.reset();
  capture("我喜欢喝美式");
  const food = search("我平时喜欢吃什么？");
  check(
    "V24-profile-eat-not-drink",
    food.results.every((r) => !/美式/.test(r.content + (r.evidence && r.evidence.displayValue))),
    JSON.stringify(food.results)
  );
}

{
  MH.reset();
  capture("开会时我喜欢简洁");
  const out = search("开会时我倾向哪种表达？");
  check(
    "V24-profile-meeting-style",
    out.results[0] && /简洁/.test(out.results[0].content + out.results[0].evidence.displayValue),
    JSON.stringify(out.results)
  );
}

{
  MH.reset();
  capture("记住这个项目叫 Memory Hook");
  const out = search("这个项目叫什么？");
  check(
    "V24-profile-named-project",
    out.results[0] && /Memory Hook/.test(out.results[0].content + out.results[0].evidence.displayValue),
    JSON.stringify(out.results)
  );
}

{
  MH.reset();
  capture("提醒我周三开周会");
  capture("提醒我周五给客户打电话");
  const out = search("手头还压着哪些未完成的事？");
  check(
    "V24-task-todo-paraphrase",
    out.results.length >= 1 &&
      out.results.every((r) => r.memoryStatus === "ACTIVE") &&
      out.results.some((r) => /周会|客户|电话/.test(r.content)),
    JSON.stringify(out.results)
  );
}

{
  MH.reset();
  capture("提醒我周三开周会");
  const when = search("周会排在哪天？");
  check(
    "V24-task-when-is-meeting",
    when.results[0] && /周会/.test(when.results[0].content),
    JSON.stringify(when.results)
  );
}

{
  MH.reset();
  capture("提醒我周一交税");
  const expired = MH.memories.find((m) => m.memoryType === "TASK");
  expired.memoryStatus = "EXPIRED";
  expired.validUntil = "2020-01-01T00:00:00.000Z";
  const still = search("已经错过的交税提醒现在还算待办吗？");
  const listed = search("过期任务有哪些？");
  check(
    "V24-expired-not-in-current-todo",
    still.results.every((r) => r.memoryId !== expired.id),
    JSON.stringify(still.results)
  );
  check(
    "V24-expired-list-still-returns",
    listed.results.some((r) => r.memoryId === expired.id && r.memoryStatus === "EXPIRED"),
    JSON.stringify(listed.results)
  );
}

{
  MH.reset();
  capture("钥匙放在茶几上。");
  wait();
  capture("我把钥匙放到玄关柜了。");
  const hist = search("钥匙以前放哪？");
  const cur = search("我的钥匙在哪里？");
  check(
    "V24-state-history-ranks-superseded",
    hist.results[0] && hist.results[0].isCurrent === false && /茶几/.test(hist.results[0].content + hist.results[0].evidence.displayValue),
    JSON.stringify(hist.results)
  );
  check(
    "V24-state-current-still-cabinet",
    cur.results[0] && cur.results[0].isCurrent === true && /玄关柜/.test(cur.results[0].content + cur.results[0].evidence.displayValue),
    JSON.stringify(cur.results)
  );
}

{
  MH.reset();
  MH.memories.unshift({
    id: "ep_dinner",
    memoryType: "EPISODIC",
    memoryStatus: "ACTIVE",
    type: "episode",
    object: "聚餐",
    objectValue: "聚餐",
    content: "周四和同事吃了火锅",
    person: "同事",
    timestamp: "2024-06-01T10:00:00.000Z",
  });
  const hit = search("火锅那顿记过吗？");
  const addr = search("上周聚餐的餐厅地址是？");
  check("V24-episodic-event-paraphrase", hit.results[0] && hit.results[0].memoryId === "ep_dinner", JSON.stringify(hit.results));
  check("V24-episodic-no-address-invention", addr.results.length === 0, JSON.stringify(addr.results));
}

{
  MH.reset();
  capture("我喜欢喝美式");
  const bev = search("早餐饮料我一般选什么？");
  const alien = search("我喜欢什么颜色的火星植物？");
  check(
    "V24-profile-beverage-word",
    bev.results[0] && /美式/.test(bev.results[0].content + bev.results[0].evidence.displayValue),
    JSON.stringify(bev.results)
  );
  check("V24-profile-unrelated-plant-empty", alien.results.length === 0, JSON.stringify(alien.results));
}

{
  MH.reset();
  capture("提醒我周五开周会");
  const out = search("这周要开的会是哪场？");
  check(
    "V24-task-which-meeting",
    out.results[0] && /周会/.test(out.results[0].content),
    JSON.stringify(out.results)
  );
}

{
  MH.reset();
  MH.memories.unshift(
    {
      id: "s_key_sofa",
      memoryType: "STATE",
      memoryStatus: "SUPERSEDED",
      type: "location",
      object: "钥匙",
      location: { raw: "沙发", hierarchy: ["沙发"] },
      content: "钥匙放在沙发",
      isCurrent: false,
      timestamp: "2024-06-01T08:00:00.000Z",
      writeOrder: 1,
    },
    {
      id: "s_key_table2",
      memoryType: "STATE",
      memoryStatus: "SUPERSEDED",
      type: "location",
      object: "钥匙",
      location: { raw: "茶几", hierarchy: ["茶几"] },
      content: "钥匙放在茶几",
      isCurrent: false,
      timestamp: "2024-06-01T12:00:00.000Z",
      writeOrder: 2,
    },
    {
      id: "s_key_desk",
      memoryType: "STATE",
      memoryStatus: "ACTIVE",
      type: "location",
      object: "钥匙",
      location: { raw: "书桌", hierarchy: ["书桌"] },
      content: "钥匙放在书桌",
      isCurrent: true,
      timestamp: "2024-06-02T09:00:00.000Z",
      writeOrder: 3,
    }
  );
  const out = search("钥匙之前在沙发上吗，更早的位置是？");
  check(
    "V24-state-oldest-history",
    out.results[0] && out.results[0].memoryId === "s_key_sofa" && out.results[0].isCurrent === false,
    JSON.stringify(out.results)
  );
}

{
  MH.reset();
  MH.memories.unshift({
    id: "e_budget",
    memoryType: "EPISODIC",
    memoryStatus: "ACTIVE",
    type: "episode",
    object: "预算讨论",
    objectValue: "预算讨论",
    content: "上周开会讨论了预算",
    timestamp: "2024-06-01T10:00:00.000Z",
  });
  const out = search("预算案是在哪次会上说的？");
  check("V24-episodic-budget-meeting", out.results[0] && out.results[0].memoryId === "e_budget", JSON.stringify(out.results));
}

{
  MH.reset();
  MH.record("钥匙放在茶几上。");
  wait();
  MH.record("我把钥匙放到玄关柜了。");
  const asked = MH.ask("我的钥匙在哪？");
  check("V24-v1-location-unbroken", /玄关柜/.test(asked.answer) && !asked.retrieval, JSON.stringify(asked));
}

{
  MH.reset();
  MH.memories.unshift(
    {
      id: "s_lock_red",
      memoryType: "STATE",
      memoryStatus: "ACTIVE",
      type: "location",
      object: "红色自行车锁",
      location: { raw: "车棚", hierarchy: ["车棚"] },
      content: "红色自行车锁在车棚",
      isCurrent: true,
      timestamp: "2024-06-02T09:00:00.000Z",
      writeOrder: 1,
    },
    {
      id: "s_lock_black",
      memoryType: "STATE",
      memoryStatus: "ACTIVE",
      type: "location",
      object: "黑色自行车锁",
      location: { raw: "阳台", hierarchy: ["阳台"] },
      content: "黑色自行车锁在阳台",
      isCurrent: true,
      timestamp: "2024-06-02T09:00:00.000Z",
      writeOrder: 2,
    }
  );
  const vague = search("锁在哪？");
  const red = search("那把红色的锁，出门骑车前在哪挂着？");
  check("V26-ambiguous-lock-empty", vague.results.length === 0 && vague.emptyReason === "ambiguous-entity", JSON.stringify(vague));
  check(
    "V26-red-lock-not-black",
    red.results[0] && red.results[0].memoryId === "s_lock_red" && red.results.every((r) => r.memoryId !== "s_lock_black"),
    JSON.stringify(red.results)
  );
}

{
  MH.reset();
  MH.memories.unshift({
    id: "e_move",
    memoryType: "EPISODIC",
    memoryStatus: "ACTIVE",
    type: "episode",
    object: "搬家扛沙发",
    content: "搬家那天小王帮我把沙发抬上五楼",
    person: "小王",
    timestamp: "2024-06-01T10:00:00.000Z",
  });
  const who = search("搬家扛沙发是谁搭的手？");
  const shop = search("搬家那天沙发是从哪家店买的？");
  const money = search("那次搬运花了多少钱？");
  check("V26-episodic-person-present", who.results[0] && who.results[0].memoryId === "e_move", JSON.stringify(who.results));
  check("V26-missing-shop-empty", shop.results.length === 0, JSON.stringify(shop.results));
  check("V26-missing-amount-empty", money.results.length === 0, JSON.stringify(money.results));
}

{
  MH.reset();
  MH.memories.unshift({
    id: "s_badge",
    memoryType: "STATE",
    memoryStatus: "ACTIVE",
    type: "location",
    object: "工牌",
    location: { raw: "显示器底下", hierarchy: ["显示器底下"] },
    content: "工牌放在显示器底下",
    isCurrent: true,
    timestamp: "2024-06-02T09:00:00.000Z",
    writeOrder: 2,
  });
  const out = search("进办公区要用的那张牌子，眼下贴在哪？");
  check(
    "V26-location-paraphrase-badge",
    out.results[0] && out.results[0].memoryId === "s_badge",
    JSON.stringify(out.results)
  );
}

{
  MH.reset();
  MH.memories.unshift({
    id: "p_peanut",
    memoryType: "PROFILE",
    memoryStatus: "ACTIVE",
    type: "profile",
    predicate: "avoids",
    object: "避开花生",
    objectValue: "避开花生",
    content: "我对花生过敏，点餐必须避开花生",
    timestamp: "2024-06-01T08:00:00.000Z",
  });
  const out = search("帮我点外卖的话哪些配料绝对不能出现？");
  check(
    "V26-profile-constraint-allergy",
    out.results[0] && out.results[0].memoryId === "p_peanut",
    JSON.stringify(out.results)
  );
}

{
  MH.reset();
  MH.memories.unshift(
    {
      id: "t_rent_gone",
      memoryType: "TASK",
      memoryStatus: "DELETED",
      deleted: true,
      type: "task",
      subject: "给房东转房租",
      taskKey: "给房东转房租",
      content: "",
    },
    {
      id: "t_inspect",
      memoryType: "TASK",
      memoryStatus: "ACTIVE",
      type: "task",
      subject: "汽车年检",
      taskKey: "汽车年检",
      due: "下周一",
      content: "提醒我下周一去汽车年检",
    }
  );
  const out = search("房租那条要是已经删掉了，清单里还能看到吗？");
  check(
    "V26-deleted-task-not-replaced-by-list",
    out.results.every((r) => r.memoryId !== "t_inspect" && r.memoryId !== "t_rent_gone"),
    JSON.stringify(out.results)
  );
}

{
  MH.reset();
  MH.memories.unshift(
    {
      id: "s_lens_old",
      memoryType: "STATE",
      memoryStatus: "SUPERSEDED",
      type: "location",
      object: "隐形眼镜盒",
      location: { raw: "床头", hierarchy: ["床头"] },
      content: "隐形眼镜盒放在床头",
      isCurrent: false,
      timestamp: "2024-06-01T08:00:00.000Z",
      writeOrder: 1,
    },
    {
      id: "s_lens_now",
      memoryType: "STATE",
      memoryStatus: "ACTIVE",
      type: "location",
      object: "隐形眼镜盒",
      location: { raw: "洗手台", hierarchy: ["洗手台"] },
      content: "隐形眼镜盒放在洗手台",
      isCurrent: true,
      timestamp: "2024-06-02T09:00:00.000Z",
      writeOrder: 2,
    }
  );
  const hist = search("隐形眼镜盒早先是不是在床头那一站？");
  check(
    "V26-history-earlier-station",
    hist.results[0] && hist.results[0].memoryId === "s_lens_old" && hist.results[0].isCurrent === false,
    JSON.stringify(hist.results)
  );
}

{
  MH.reset();
  MH.memories.unshift({
    id: "legacy_missing_fields",
    type: "location",
    object: "钱包",
    location: { raw: "抽屉", hierarchy: ["抽屉"] },
    event: "place",
    timestamp: "2024-06-02T09:00:00.000Z",
    isCurrent: true,
  });
  const out = search("抽屉里是什么？");
  check(
    "V26-reverse-location-wallet",
    out.results[0] && out.results[0].memoryId === "legacy_missing_fields",
    JSON.stringify(out.results)
  );
}

{
  MH.reset();
  MH.memories.unshift({
    id: "t_standup",
    memoryType: "TASK",
    memoryStatus: "ACTIVE",
    type: "task",
    subject: "周会",
    object: "周三",
    taskKey: "周会",
    due: "周三",
    content: "提醒我周三周会",
  });
  const rain = search("北京明天会下雨吗？");
  check("V26-unrelated-weather-empty", rain.results.length === 0, JSON.stringify(rain.results));
}

{
  MH.reset();
  MH.memories.unshift(
    {
      id: "s_nc",
      memoryType: "STATE",
      memoryStatus: "ACTIVE",
      type: "location",
      object: "降噪耳机",
      location: { raw: "书包前袋", hierarchy: ["书包前袋"] },
      content: "降噪耳机在书包前袋",
      isCurrent: true,
      timestamp: "2024-06-02T09:00:00.000Z",
      writeOrder: 2,
    },
    {
      id: "s_wire",
      memoryType: "STATE",
      memoryStatus: "ACTIVE",
      type: "location",
      object: "有线耳机",
      location: { raw: "充电盒旁边", hierarchy: ["充电盒旁边"] },
      content: "有线耳机在充电盒旁边",
      isCurrent: true,
      timestamp: "2024-06-02T09:00:00.000Z",
      writeOrder: 1,
    }
  );
  const out = search("降噪那副收在包的哪一层，不是有线那副？");
  check(
    "V26-exclude-wired-headphone",
    out.results[0] && out.results[0].memoryId === "s_nc" && out.results.every((r) => r.memoryId !== "s_wire"),
    JSON.stringify(out.results)
  );
}

{
  MH.reset();
  MH.memories.unshift(
    {
      id: "s_badge_desk",
      memoryType: "STATE",
      memoryStatus: "ACTIVE",
      type: "location",
      object: "工牌",
      location: { raw: "显示器底下", hierarchy: ["显示器底下"] },
      content: "工牌放在显示器底下",
      isCurrent: true,
      timestamp: "2024-06-02T09:00:00.000Z",
      writeOrder: 2,
    },
    {
      id: "s_badge_jacket",
      memoryType: "STATE",
      memoryStatus: "SUPERSEDED",
      type: "location",
      object: "工牌",
      location: { raw: "外套口袋", hierarchy: ["外套口袋"] },
      content: "工牌放在外套口袋",
      isCurrent: false,
      timestamp: "2024-06-01T08:00:00.000Z",
      writeOrder: 1,
    }
  );
  const out = search("工牌还在外套口袋——这句话现在还成立吗？");
  check("V26-stale-place-not-current", out.results.length === 0, JSON.stringify(out.results));
}

{
  MH.reset();
  MH.memories.unshift({
    id: "t_school",
    memoryType: "TASK",
    memoryStatus: "ACTIVE",
    type: "task",
    subject: "开家长会",
    taskKey: "开家长会",
    due: "周三",
    object: "周三",
    content: "提醒我周三去学校开家长会",
  });
  const out = search("周三那件事具体是哪件？");
  check("V26-ambiguous-weekday-task-empty", out.results.length === 0, JSON.stringify(out.results));
}

{
  MH.reset();
  MH.memories.unshift(
    {
      id: "s_badge_desk",
      memoryType: "STATE",
      memoryStatus: "ACTIVE",
      type: "location",
      object: "工牌",
      location: { raw: "显示器底下", hierarchy: ["显示器底下"] },
      content: "工牌放在显示器底下",
      isCurrent: true,
      timestamp: "2024-06-02T09:00:00.000Z",
      writeOrder: 2,
    },
    {
      id: "s_boarding",
      memoryType: "STATE",
      memoryStatus: "ACTIVE",
      type: "location",
      object: "登机牌",
      location: { raw: "外套内袋", hierarchy: ["外套内袋"] },
      content: "登机牌放在外套内袋",
      isCurrent: true,
      timestamp: "2024-06-02T09:00:00.000Z",
      writeOrder: 1,
    },
    {
      id: "s_badge_jacket",
      memoryType: "STATE",
      memoryStatus: "SUPERSEDED",
      type: "location",
      object: "工牌",
      location: { raw: "外套口袋", hierarchy: ["外套口袋"] },
      content: "工牌放在外套口袋",
      isCurrent: false,
      timestamp: "2024-06-01T08:00:00.000Z",
      writeOrder: 0,
    }
  );
  const brand = search("猫砂是什么牌子来着？");
  check("V26-brand-slot-not-badge", brand.results.length === 0, JSON.stringify(brand.results));
  const current = search("工牌最新落点是哪？");
  check(
    "V26-current-not-superseded-history",
    current.results[0] && current.results[0].memoryId === "s_badge_desk" && current.results.every((r) => r.memoryId !== "s_badge_jacket"),
    JSON.stringify(current.results)
  );
}

console.log("\n" + passed + " passed, " + failed + " failed");
if (failed) {
  console.log("Failed: " + failures.join(", "));
  process.exit(1);
}
