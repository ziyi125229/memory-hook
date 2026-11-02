/**
 * Builds the frozen V2.3 Gold Set.
 * Labels follow intended product behavior, not current retrieveMemories() hits.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.join(__dirname, "..", "memory-evaluation-dataset.json");

const T0 = "2026-03-01T08:00:00.000Z";
const T1 = "2026-03-01T12:00:00.000Z";
const T2 = "2026-03-02T09:00:00.000Z";
const T3 = "2026-03-03T18:30:00.000Z";

function loc(raw) {
  return { raw, hierarchy: [raw] };
}

function base(partial) {
  return Object.assign(
    {
      type: "general",
      memoryStatus: "ACTIVE",
      subject: "user",
      tags: [],
      timestamp: T0,
      createdAt: T0,
      updatedAt: T0,
      writeOrder: 1,
      confidence: 0.88,
      source: "rule",
      isCurrent: false,
    },
    partial
  );
}

function profile(id, object, extra) {
  extra = extra || {};
  return base({
    id,
    memoryType: "PROFILE",
    type: "profile",
    predicate: extra.predicate || "prefers",
    object,
    objectValue: object,
    content: extra.content || "我喜欢" + object,
    tags: extra.tags || [],
    writeOrder: extra.writeOrder || 1,
    timestamp: extra.timestamp || T0,
    memoryStatus: extra.memoryStatus || "ACTIVE",
    subject: extra.subject || "user",
  });
}

function task(id, title, due, extra) {
  extra = extra || {};
  return base({
    id,
    memoryType: "TASK",
    type: "task",
    subject: title,
    predicate: due ? "scheduled_on" : "task",
    object: due || title,
    objectValue: due || title,
    taskKey: title,
    due: due || "",
    content: extra.content || (due ? "提醒我" + due + title : "提醒我" + title),
    memoryStatus: extra.memoryStatus || "ACTIVE",
    validUntil: extra.validUntil,
    writeOrder: extra.writeOrder || 1,
    timestamp: extra.timestamp || T0,
  });
}

function state(id, object, place, extra) {
  extra = extra || {};
  const current = extra.isCurrent === true;
  return base({
    id,
    memoryType: extra.memoryType || "STATE",
    type: extra.type || "location",
    object,
    subject: object,
    predicate: "location",
    objectValue: loc(place),
    location: loc(place),
    event: extra.event || "place",
    status: extra.status || "stored",
    content: extra.content || object + "放在" + place,
    originalText: extra.content || object + "放在" + place,
    isCurrent: current,
    memoryStatus: extra.memoryStatus || (current ? "ACTIVE" : "SUPERSEDED"),
    writeOrder: extra.writeOrder || 1,
    timestamp: extra.timestamp || T0,
    supersededBy: extra.supersededBy,
    supersedes: extra.supersedes,
    person: extra.person || null,
  });
}

function episode(id, object, content, extra) {
  extra = extra || {};
  return base({
    id,
    memoryType: "EPISODIC",
    type: "episode",
    predicate: "happened",
    object,
    objectValue: object,
    content,
    person: extra.person || null,
    timestamp: extra.timestamp || T2,
    writeOrder: extra.writeOrder || 1,
  });
}

function tombstone(id, extra) {
  extra = extra || {};
  return {
    id,
    memoryType: extra.memoryType || "PROFILE",
    type: "general",
    memoryStatus: "DELETED",
    deleted: true,
    content: "",
    originalText: "",
    subject: "",
    predicate: "",
    object: "",
    objectValue: null,
    tags: [],
    timestamp: extra.timestamp || T3,
    createdAt: extra.createdAt || T0,
    updatedAt: extra.timestamp || T3,
    writeOrder: extra.writeOrder || 2,
    isCurrent: false,
    source: "system",
  };
}

function sample(id, split, category, query, memories, expected, extra) {
  extra = extra || {};
  const shouldReturnEmpty = extra.shouldReturnEmpty != null ? extra.shouldReturnEmpty : expected.length === 0;
  return {
    id,
    split,
    category,
    query,
    memories,
    expectedMemoryIds: expected,
    shouldReturnEmpty,
    expectedTypes: extra.expectedTypes || defaultTypes(category, extra),
    expectedCurrentState: extra.expectedCurrentState || "n/a",
    forbiddenMemoryIds: extra.forbiddenMemoryIds || [],
    notes: extra.notes,
  };
}

function defaultTypes(category, extra) {
  if (extra.expectedTypes) return extra.expectedTypes;
  if (category === "EMPTY") return [];
  if (category === "LIFECYCLE") return extra.types || [];
  if (category === "LEGACY") return extra.types || ["STATE"];
  return [category];
}

const coffee = [
  profile("p_americano", "美式", { content: "我喜欢喝美式", writeOrder: 2 }),
  profile("p_oneoff_ramen", "拉面", { content: "这次去日本想吃拉面", tags: ["one-off"], writeOrder: 1 }),
];
const styles = [
  profile("p_meeting_brief", "简洁", { content: "开会时我喜欢简洁", tags: ["scope:开会"], subject: "开会", predicate: "prefers_in_scope", writeOrder: 1 }),
  profile("p_report_detail", "详细", { content: "写周报时我喜欢详细", tags: ["scope:写周报"], subject: "写周报", predicate: "prefers_in_scope", writeOrder: 2 }),
];
const named = [profile("p_named_hook", "Memory Hook", { predicate: "named", subject: "这个项目", content: "记住这个项目叫 Memory Hook", object: "Memory Hook" })];
const teaPref = [profile("p_green_tea", "绿茶", { content: "我平时都喝绿茶" })];
const tasksBasic = [
  task("t_standup", "周会", "周三", { writeOrder: 1 }),
  task("t_call", "给客户打电话", "周五", { content: "提醒我周五给客户打电话", writeOrder: 2 }),
];
const taskRescheduled = [task("t_standup_v2", "周会", "周五", { content: "提醒我周五开周会", writeOrder: 2, timestamp: T1 })];
const taskExpired = [
  task("t_expired", "交税", "周一", { memoryStatus: "EXPIRED", validUntil: "2020-01-01T00:00:00.000Z", content: "提醒我周一交税", writeOrder: 1 }),
  task("t_active_mail", "寄快递", "周四", { content: "提醒我周四寄快递", writeOrder: 2 }),
];
const keys = [
  state("s_key_table", "钥匙", "茶几", { isCurrent: false, writeOrder: 1, timestamp: T0, supersededBy: "s_key_cabinet" }),
  state("s_key_cabinet", "钥匙", "玄关柜", { isCurrent: true, writeOrder: 2, timestamp: T1, supersedes: "s_key_table" }),
];
const keysThree = [
  state("s_key_sofa", "钥匙", "沙发", { isCurrent: false, writeOrder: 1, timestamp: T0, supersededBy: "s_key_table2" }),
  state("s_key_table2", "钥匙", "茶几", { isCurrent: false, writeOrder: 2, timestamp: T1, supersedes: "s_key_sofa", supersededBy: "s_key_desk" }),
  state("s_key_desk", "钥匙", "书桌", { isCurrent: true, writeOrder: 3, timestamp: T2, supersedes: "s_key_table2" }),
];
const keysSameTs = [
  state("s_key_old_same", "钥匙", "茶几", { isCurrent: false, writeOrder: 1, timestamp: T1, supersededBy: "s_key_new_same" }),
  state("s_key_new_same", "钥匙", "玄关柜", { isCurrent: true, writeOrder: 2, timestamp: T1, supersedes: "s_key_old_same" }),
];
const charger = [
  state("s_charger_lend", "充电宝", "李四", {
    isCurrent: true,
    writeOrder: 1,
    event: "lend",
    status: "lent",
    person: "李四",
    type: "lending",
    content: "充电宝借给李四了",
    memoryStatus: "ACTIVE",
    objectValue: "李四",
    location: null,
  }),
];
const epBudget = [episode("e_budget", "预算讨论", "上周开会讨论了预算")];
const epDinner = [episode("e_dinner", "聚餐", "周四和同事吃了火锅", { person: "同事" })];
const mixedStore = coffee.concat(tasksBasic).concat(keys);

const samples = [];

function add(id, split, category, query, memories, expected, extra) {
  samples.push(sample(id, split, category, query, memories.map((m) => JSON.parse(JSON.stringify(m))), expected, extra));
}

// ----- PROFILE development -----
add("dev-PROFILE-01", "development", "PROFILE", "我平时喜欢喝什么咖啡？", coffee, ["p_americano"], {
  forbiddenMemoryIds: ["p_oneoff_ramen"],
  notes: "咖啡同义应对应美式长期偏好；一次性拉面不得召回。",
});
add("dev-PROFILE-02", "development", "PROFILE", "我对咖啡有什么偏好？", coffee, ["p_americano"], {
  forbiddenMemoryIds: ["p_oneoff_ramen"],
  notes: "同义问法：偏好 / 咖啡。",
});
add("dev-PROFILE-03", "development", "PROFILE", "我更习惯喝什么？", coffee, ["p_americano"], {
  forbiddenMemoryIds: ["p_oneoff_ramen"],
  notes: "习惯问法应对稳定饮品偏好。",
});
add("dev-PROFILE-04", "development", "PROFILE", "默认给我来一杯什么？", coffee, ["p_americano"], {
  forbiddenMemoryIds: ["p_oneoff_ramen"],
  notes: "口语点单问法，仍应对美式。",
});
add("dev-PROFILE-05", "development", "PROFILE", "开会时我倾向哪种表达？", styles, ["p_meeting_brief"], {
  notes: "范围偏好：开会 → 简洁。",
});
add("dev-PROFILE-06", "development", "PROFILE", "写周报的时候风格是怎样的？", styles, ["p_report_detail"], {
  notes: "范围偏好：周报 → 详细。",
});
add("dev-PROFILE-07", "development", "PROFILE", "我喜欢什么风格？", styles, ["p_report_detail", "p_meeting_brief"], {
  notes: "无范围时两条风格偏好都应召回，较新 writeOrder 在前。",
});
add("dev-PROFILE-08", "development", "PROFILE", "这个项目叫什么？", named, ["p_named_hook"], {
  notes: "具名事实 PROFILE。",
});
add("dev-PROFILE-09", "development", "PROFILE", "我平时喜欢吃什么？", coffee, [], {
  shouldReturnEmpty: true,
  forbiddenMemoryIds: ["p_oneoff_ramen", "p_americano"],
  notes: "问的是吃什么；美式是喝的，拉面是 one-off，都不应作为饮食长期偏好。",
});
add("dev-PROFILE-10", "development", "PROFILE", "我通常喝绿茶还是别的茶？", teaPref, ["p_green_tea"], {
  notes: "绿茶稳定偏好。",
});
add("dev-PROFILE-11", "development", "PROFILE", "别推荐拿铁，我常喝的是哪款？", coffee, ["p_americano"], {
  forbiddenMemoryIds: ["p_oneoff_ramen"],
  notes: "排除拿铁后仍应落到美式。",
});
add("dev-PROFILE-12", "development", "PROFILE", "早餐饮料我一般选什么？", coffee, ["p_americano"], {
  forbiddenMemoryIds: ["p_oneoff_ramen"],
  notes: "饮料/早餐转述，产品上仍应对咖啡偏好。",
});
add("dev-PROFILE-13", "development", "PROFILE", "我给自己定过什么口味吗？", coffee, ["p_americano"], {
  notes: "较含糊但仍指向已有饮品偏好。",
});
add("dev-PROFILE-14", "development", "PROFILE", "会议纪要要写短一点还是长一点？", styles, ["p_meeting_brief"], {
  notes: "开会简洁的转述。",
});
add("dev-PROFILE-15", "development", "PROFILE", "周报是写细还是写粗？", styles, ["p_report_detail"], {
  notes: "周报详细的转述。",
});
add("dev-PROFILE-16", "development", "PROFILE", "仓库里那个项目名称是？", named, ["p_named_hook"], {
  notes: "项目命名的另一种问法。",
});

// PROFILE holdout
add("hold-PROFILE-01", "holdout", "PROFILE", "早上起来我通常配什么咖啡？", coffee, ["p_americano"], {
  forbiddenMemoryIds: ["p_oneoff_ramen"],
  notes: "留出集：早餐+咖啡转述。",
});
add("hold-PROFILE-02", "holdout", "PROFILE", "提神的时候我点哪一种？", coffee, ["p_americano"], {
  forbiddenMemoryIds: ["p_oneoff_ramen"],
  notes: "留出集：不出现咖啡二字。",
});
add("hold-PROFILE-03", "holdout", "PROFILE", "例会发言要收着点还是展开说？", styles, ["p_meeting_brief"], {
  notes: "留出集：例会风格。",
});
add("hold-PROFILE-04", "holdout", "PROFILE", "同步周进展时写得密一点还是疏一点？", styles, ["p_report_detail"], {
  notes: "留出集：周报风格换说法。",
});
add("hold-PROFILE-05", "holdout", "PROFILE", "那个新工具项目取过什么名字？", named, ["p_named_hook"], {
  notes: "留出集：命名问法。",
});
add("hold-PROFILE-06", "holdout", "PROFILE", "日本那趟我想吃的东西算长期口味吗？", coffee, [], {
  shouldReturnEmpty: true,
  forbiddenMemoryIds: ["p_oneoff_ramen"],
  notes: "一次性旅行饮食不得当长期偏好。",
});
add("hold-PROFILE-07", "holdout", "PROFILE", "我爱喝的那款黑咖啡是什么？", coffee, ["p_americano"], {
  forbiddenMemoryIds: ["p_oneoff_ramen"],
  notes: "黑咖啡转述美式。",
});
add("hold-PROFILE-08", "holdout", "PROFILE", "我给茶类定过默认选择吗？", teaPref, ["p_green_tea"], {
  notes: "留出集：茶偏好。",
});

// ----- TASK development -----
add("dev-TASK-01", "development", "TASK", "我有哪些待办事项？", tasksBasic, ["t_call", "t_standup"], {
  notes: "两条 ACTIVE 任务都应作为待办返回，较新者优先。",
});
add("dev-TASK-02", "development", "TASK", "周会排在哪天？", tasksBasic, ["t_standup"], {
  notes: "按任务标题检索截止日。",
});
add("dev-TASK-03", "development", "TASK", "客户电话是什么时候？", tasksBasic, ["t_call"], {
  notes: "另一条任务的时间。",
});
add("dev-TASK-04", "development", "TASK", "待办清单里还剩什么？", tasksBasic, ["t_call", "t_standup"], {
  notes: "待办清单转述。",
});
add("dev-TASK-05", "development", "TASK", "这周要开的会是哪场？", taskRescheduled, ["t_standup_v2"], {
  notes: "改期后只剩周五周会。",
});
add("dev-TASK-06", "development", "TASK", "周会改期之后是哪天？", taskRescheduled, ["t_standup_v2"], {
  notes: "应返回周五，不得再当周三。",
});
add("dev-TASK-07", "development", "TASK", "我有哪些待办事项？", taskExpired, ["t_active_mail"], {
  forbiddenMemoryIds: ["t_expired"],
  notes: "过期交税不得作为有效待办优先。",
});
add("dev-TASK-08", "development", "TASK", "过期任务有哪些？", taskExpired, ["t_expired"], {
  notes: "明确问过期时可以返回 EXPIRED 任务。",
});
add("dev-TASK-09", "development", "TASK", "寄快递安排在哪天？", taskExpired, ["t_active_mail"], {
  forbiddenMemoryIds: ["t_expired"],
  notes: "有效任务按标题检索。",
});
add("dev-TASK-10", "development", "TASK", "重复提醒周三开周会后，待办还剩几条周会？", [task("t_standup_once", "周会", "周三")], ["t_standup_once"], {
  notes: "去重后只应有一条周会。",
});
add("dev-TASK-11", "development", "TASK", "日程上还有什么要处理？", tasksBasic, ["t_call", "t_standup"], {
  notes: "日程转述待办。",
});
add("dev-TASK-12", "development", "TASK", "给客户打电话改过日期吗，现在是哪天？", tasksBasic, ["t_call"], {
  notes: "任务时间确认。",
});
add("dev-TASK-13", "development", "TASK", "周一交税还要做吗？", [taskExpired[0]], [], {
  shouldReturnEmpty: true,
  forbiddenMemoryIds: ["t_expired"],
  notes: "仅有过期任务时，普通待办问法不应把它当有效待办。",
});
add("dev-TASK-14", "development", "TASK", "我有哪些待办事项？", [taskExpired[0]], [], {
  shouldReturnEmpty: true,
  forbiddenMemoryIds: ["t_expired"],
  notes: "只有 EXPIRED 时待办应为空。",
});
add("dev-TASK-15", "development", "TASK", "提醒过我什么会？", taskRescheduled, ["t_standup_v2"], {
  notes: "会/周会。",
});
add("dev-TASK-16", "development", "TASK", "周五有什么要办？", tasksBasic, ["t_call"], {
  notes: "按星期过滤任务。",
});

// TASK holdout
add("hold-TASK-01", "holdout", "TASK", "手头还压着哪些未完成的事？", tasksBasic, ["t_call", "t_standup"], {
  notes: "留出集：不出现待办二字。",
});
add("hold-TASK-02", "holdout", "TASK", "例会挪到后面之后是星期几？", taskRescheduled, ["t_standup_v2"], {
  notes: "留出集：改期问法。",
});
add("hold-TASK-03", "holdout", "TASK", "过了截止日期的事还要不要列在清单上？", taskExpired, ["t_active_mail"], {
  forbiddenMemoryIds: ["t_expired"],
  notes: "有效待办仍是寄快递。",
});
add("hold-TASK-04", "holdout", "TASK", "要给客户去电是哪天来着？", tasksBasic, ["t_call"], {
  notes: "留出集：去电=打电话。",
});
add("hold-TASK-05", "holdout", "TASK", "已经错过的交税提醒现在还算待办吗？", [taskExpired[0]], [], {
  shouldReturnEmpty: true,
  forbiddenMemoryIds: ["t_expired"],
  notes: "过期任务不是有效待办。",
});
add("hold-TASK-06", "holdout", "TASK", "这周邮包相关的安排是？", taskExpired, ["t_active_mail"], {
  forbiddenMemoryIds: ["t_expired"],
  notes: "寄快递换说法。",
});

// ----- STATE development -----
add("dev-STATE-01", "development", "STATE", "我的钥匙在哪里？", keys, ["s_key_cabinet"], {
  expectedCurrentState: "current",
  forbiddenMemoryIds: [],
  notes: "当前状态是玄关柜；茶几可作为历史证据但不得排在当前之前。",
});
add("dev-STATE-02", "development", "STATE", "钥匙现在搁哪儿了？", keys, ["s_key_cabinet"], {
  expectedCurrentState: "current",
  notes: "现在/搁哪儿。",
});
add("dev-STATE-03", "development", "STATE", "钥匙以前放哪？", keys, ["s_key_table"], {
  expectedCurrentState: "history",
  notes: "历史查询应对茶几。",
});
add("dev-STATE-04", "development", "STATE", "钥匙原来在什么地方？", keys, ["s_key_table"], {
  expectedCurrentState: "history",
  notes: "原来=历史。",
});
add("dev-STATE-05", "development", "STATE", "钥匙最后一次放到哪了？", keysThree, ["s_key_desk"], {
  expectedCurrentState: "current",
  notes: "三次变更后当前是书桌。",
});
add("dev-STATE-06", "development", "STATE", "钥匙之前在沙发上吗，更早的位置是？", keysThree, ["s_key_sofa"], {
  expectedCurrentState: "history",
  notes: "最早历史位置。",
});
add("dev-STATE-07", "development", "STATE", "我的钥匙在哪里？", keysSameTs, ["s_key_new_same"], {
  expectedCurrentState: "current",
  notes: "相同 timestamp 时按 writeOrder，后写入的玄关柜是 Current。",
});
add("dev-STATE-08", "development", "STATE", "充电宝借给谁了？", charger, ["s_charger_lend"], {
  expectedCurrentState: "current",
  expectedTypes: ["STATE"],
  notes: "借出当前持有人。",
});
add("dev-STATE-09", "development", "STATE", "那串钥匙最后搁哪儿了？", keys, ["s_key_cabinet"], {
  expectedCurrentState: "current",
  notes: "那串钥匙=钥匙。",
});
add("dev-STATE-10", "development", "STATE", "钥匙曾经放在茶几，现在还在那儿吗？", keys, ["s_key_cabinet"], {
  expectedCurrentState: "current",
  notes: "对比问法仍应回答当前。",
});
add("dev-STATE-11", "development", "STATE", "书桌是不是钥匙最新的位置？", keysThree, ["s_key_desk"], {
  expectedCurrentState: "current",
  notes: "确认最新位置。",
});
add("dev-STATE-12", "development", "STATE", "钥匙从沙发到茶几之后去哪了？", keysThree, ["s_key_desk"], {
  expectedCurrentState: "current",
  notes: "变更链终点。",
});
add("dev-STATE-13", "development", "STATE", "钥匙之前放茶几的记录还在吗？", keys, ["s_key_table"], {
  expectedCurrentState: "history",
  notes: "历史记录可追溯，不得当 Current。",
});
add("dev-STATE-14", "development", "STATE", "我把钥匙放到玄关柜了，现在能查到吗？", keys, ["s_key_cabinet"], {
  expectedCurrentState: "current",
  notes: "当前放置确认。",
});
add("dev-STATE-15", "development", "STATE", "钥匙在玄关还是茶几？", keys, ["s_key_cabinet"], {
  expectedCurrentState: "current",
  notes: "二选一当前。",
});
add("dev-STATE-16", "development", "STATE", "李四还拿着充电宝吗？", charger, ["s_charger_lend"], {
  expectedCurrentState: "current",
  notes: "借出状态确认。",
});

// STATE holdout
add("hold-STATE-01", "holdout", "STATE", "进门那串钥匙丢在哪件家具上了？", keys, ["s_key_cabinet"], {
  expectedCurrentState: "current",
  notes: "留出集：家具转述。",
});
add("hold-STATE-02", "holdout", "STATE", "钥匙最开始被记下的位置是？", keys, ["s_key_table"], {
  expectedCurrentState: "history",
  notes: "留出集：最开始=历史。",
});
add("hold-STATE-03", "holdout", "STATE", "同一时刻写了两次，哪次算当前？", keysSameTs, ["s_key_new_same"], {
  expectedCurrentState: "current",
  notes: "writeOrder 而不是 timestamp。",
});
add("hold-STATE-04", "holdout", "STATE", "移动三次之后钥匙停在哪？", keysThree, ["s_key_desk"], {
  expectedCurrentState: "current",
  notes: "多次变更。",
});
add("hold-STATE-05", "holdout", "STATE", "谁还欠我一个充电宝？", charger, ["s_charger_lend"], {
  expectedCurrentState: "current",
  notes: "借出换问法。",
});
add("hold-STATE-06", "holdout", "STATE", "茶几上的钥匙记录是不是已经过时了？", keys, ["s_key_cabinet"], {
  expectedCurrentState: "current",
  notes: "过时历史 vs 当前。",
});
add("hold-STATE-07", "holdout", "STATE", "钥匙曾经在沙发，那是当前吗？", keysThree, ["s_key_desk"], {
  expectedCurrentState: "current",
  notes: "否定历史为当前。",
});
add("hold-STATE-08", "holdout", "STATE", "钥匙在变成书桌之前的上一站是？", keysThree, ["s_key_table2"], {
  expectedCurrentState: "history",
  notes: "中间历史节点。",
});

// ----- EPISODIC development -----
add("dev-EPISODIC-01", "development", "EPISODIC", "上周开会讨论了什么？", epBudget, ["e_budget"], {
  notes: "已知事件应召回预算讨论。",
});
add("dev-EPISODIC-02", "development", "EPISODIC", "例会上拍板的是哪件事？", epBudget, ["e_budget"], {
  notes: "例会/讨论转述。",
});
add("dev-EPISODIC-03", "development", "EPISODIC", "上周和谁一起吃的饭？", epBudget, [], {
  shouldReturnEmpty: true,
  notes: "预算记忆没有用餐人物，不得编造。",
});
add("dev-EPISODIC-04", "development", "EPISODIC", "那次会是几点开始的？", epBudget, [], {
  shouldReturnEmpty: true,
  notes: "没有会议时刻字段，不得编造时间。",
});
add("dev-EPISODIC-05", "development", "EPISODIC", "周四吃饭是和谁？", epDinner, ["e_dinner"], {
  notes: "有 person 字段时可召回。",
});
add("dev-EPISODIC-06", "development", "EPISODIC", "火锅那顿记过吗？", epDinner, ["e_dinner"], {
  notes: "按事件内容召回。",
});
add("dev-EPISODIC-07", "development", "EPISODIC", "预算案是在哪次会上说的？", epBudget, ["e_budget"], {
  notes: "预算关键词。",
});
add("dev-EPISODIC-08", "development", "EPISODIC", "上周聚餐的餐厅地址是？", epDinner, [], {
  shouldReturnEmpty: true,
  notes: "没有地址字段，不得编造。",
});
add("dev-EPISODIC-09", "development", "EPISODIC", "同事那顿饭吃的什么？", epDinner, ["e_dinner"], {
  notes: "人物+用餐。",
});
add("dev-EPISODIC-10", "development", "EPISODIC", "上次开会有没有提到招聘？", epBudget, [], {
  shouldReturnEmpty: true,
  notes: "记忆是预算不是招聘，不得编造。",
});
add("dev-EPISODIC-11", "development", "EPISODIC", "讨论预算的记录还在吗？", epBudget, ["e_budget"], {
  notes: "直接事件确认。",
});

// EPISODIC holdout
add("hold-EPISODIC-01", "holdout", "EPISODIC", "那次例会到底敲定了什么议题？", epBudget, ["e_budget"], {
  notes: "留出集：议题。",
});
add("hold-EPISODIC-02", "holdout", "EPISODIC", "和谁吃的火锅？", epDinner, ["e_dinner"], {
  notes: "留出集：人物。",
});
add("hold-EPISODIC-03", "holdout", "EPISODIC", "那次会请了哪位客户来？", epBudget, [], {
  shouldReturnEmpty: true,
  notes: "没有客户字段，不得编造。",
});
add("hold-EPISODIC-04", "holdout", "EPISODIC", "聚餐花了多少钱？", epDinner, [], {
  shouldReturnEmpty: true,
  notes: "没有金额，不得编造。",
});
add("hold-EPISODIC-05", "holdout", "EPISODIC", "预算讨论是不是上周的事？", epBudget, ["e_budget"], {
  notes: "时间确认但只返回已有事件。",
});

// ----- EMPTY development -----
add("dev-EMPTY-01", "development", "EMPTY", "今天天气怎么样？", mixedStore, [], {
  shouldReturnEmpty: true,
  notes: "无关主题。",
});
add("dev-EMPTY-02", "development", "EMPTY", "火星植物需要浇多少水？", mixedStore, [], {
  shouldReturnEmpty: true,
  notes: "无关主题。",
});
add("dev-EMPTY-03", "development", "EMPTY", "附近哪家店在打折？", mixedStore, [], {
  shouldReturnEmpty: true,
  notes: "外部世界知识，记忆库没有。",
});
add("dev-EMPTY-04", "development", "EMPTY", "我护照号码是多少？", mixedStore, [], {
  shouldReturnEmpty: true,
  notes: "信息不足且库中无护照。",
});
add("dev-EMPTY-05", "development", "EMPTY", "现在该不该出门？", mixedStore, [], {
  shouldReturnEmpty: true,
  notes: "决策建议，不是记忆检索。",
});
add("dev-EMPTY-06", "development", "EMPTY", "北京明天会下雨吗？", mixedStore, [], {
  shouldReturnEmpty: true,
  notes: "天气预测。",
});
add("dev-EMPTY-07", "development", "EMPTY", "我喜欢什么颜色的火星植物？", coffee, [], {
  shouldReturnEmpty: true,
  forbiddenMemoryIds: ["p_americano", "p_oneoff_ramen"],
  notes: "带喜欢但主题无关，不得因喜欢二字召回美式。",
});
add("dev-EMPTY-08", "development", "EMPTY", "股票代码 600000 现在多少？", mixedStore, [], {
  shouldReturnEmpty: true,
  notes: "金融行情。",
});
add("dev-EMPTY-09", "development", "EMPTY", "帮我翻译这段日文。", mixedStore, [], {
  shouldReturnEmpty: true,
  notes: "翻译请求不是记忆。",
});
add("dev-EMPTY-10", "development", "EMPTY", "我的雨伞在哪？", keys, [], {
  shouldReturnEmpty: true,
  forbiddenMemoryIds: ["s_key_cabinet", "s_key_table"],
  notes: "问雨伞不得返回钥匙。",
});
add("dev-EMPTY-11", "development", "EMPTY", "下周一航班是几点？", tasksBasic, [], {
  shouldReturnEmpty: true,
  forbiddenMemoryIds: ["t_standup", "t_call"],
  notes: "没有航班记忆。",
});
add("dev-EMPTY-12", "development", "EMPTY", "密码是什么？", mixedStore, [], {
  shouldReturnEmpty: true,
  notes: "库中无密码。",
});
add("dev-EMPTY-13", "development", "EMPTY", "随便记点东西了吗？", [], [], {
  shouldReturnEmpty: true,
  notes: "空记忆库。",
});
add("dev-EMPTY-14", "development", "EMPTY", "我养过猫吗？", epBudget, [], {
  shouldReturnEmpty: true,
  notes: "事件库无宠物。",
});

// EMPTY holdout
add("hold-EMPTY-01", "holdout", "EMPTY", "今晚看哪部电影好？", mixedStore, [], {
  shouldReturnEmpty: true,
  notes: "推荐问题。",
});
add("hold-EMPTY-02", "holdout", "EMPTY", "我的耳机放哪了？", keys, [], {
  shouldReturnEmpty: true,
  forbiddenMemoryIds: ["s_key_cabinet", "s_key_table"],
  notes: "问耳机不得返回钥匙。",
});
add("hold-EMPTY-03", "holdout", "EMPTY", "美元汇率是多少？", mixedStore, [], {
  shouldReturnEmpty: true,
  notes: "外部行情。",
});
add("hold-EMPTY-04", "holdout", "EMPTY", "我有没有说过自己怕香菜？", coffee, [], {
  shouldReturnEmpty: true,
  forbiddenMemoryIds: ["p_americano"],
  notes: "未记录的食物厌恶。",
});
add("hold-EMPTY-05", "holdout", "EMPTY", "下一次体检安排了吗？", tasksBasic, [], {
  shouldReturnEmpty: true,
  notes: "无体检任务。",
});
add("hold-EMPTY-06", "holdout", "EMPTY", "谁来过家里？", keys, [], {
  shouldReturnEmpty: true,
  notes: "无访客事件。",
});

// ----- LIFECYCLE development -----
const deletedPref = [tombstone("p_deleted_americano", { memoryType: "PROFILE", createdAt: T0 }), profile("p_keep_tea", "绿茶", { content: "我平时都喝绿茶" })];
add("dev-LIFECYCLE-01", "development", "LIFECYCLE", "我平时喜欢喝什么咖啡？", deletedPref, [], {
  shouldReturnEmpty: true,
  forbiddenMemoryIds: ["p_deleted_americano"],
  expectedTypes: [],
  notes: "DELETED 美式不得召回。",
});
add("dev-LIFECYCLE-02", "development", "LIFECYCLE", "我平时喝什么？", deletedPref, ["p_keep_tea"], {
  forbiddenMemoryIds: ["p_deleted_americano"],
  expectedTypes: ["PROFILE"],
  notes: "删除美式后可回落到绿茶。",
});
const supPref = [
  profile("p_old_coffee", "美式", { memoryStatus: "SUPERSEDED", content: "我喜欢喝美式", writeOrder: 1 }),
  profile("p_new_coffee", "拿铁", { content: "我现在喜欢拿铁", writeOrder: 2, timestamp: T1 }),
];
add("dev-LIFECYCLE-03", "development", "LIFECYCLE", "我平时喜欢喝什么咖啡？", supPref, ["p_new_coffee"], {
  forbiddenMemoryIds: ["p_old_coffee"],
  expectedTypes: ["PROFILE"],
  notes: "当前偏好是拿铁；SUPERSEDED 美式不得当当前。",
});
add("dev-LIFECYCLE-04", "development", "LIFECYCLE", "我以前喜欢喝什么咖啡？", supPref, ["p_old_coffee"], {
  expectedTypes: ["PROFILE"],
  expectedCurrentState: "history",
  notes: "明确历史问法才允许 SUPERSEDED 偏好。",
});
add("dev-LIFECYCLE-05", "development", "LIFECYCLE", "我的钥匙在哪里？", keys, ["s_key_cabinet"], {
  expectedTypes: ["STATE"],
  expectedCurrentState: "current",
  notes: "SUPERSEDED 茶几不得当 Current。",
});
add("dev-LIFECYCLE-06", "development", "LIFECYCLE", "钥匙以前放哪？", keys, ["s_key_table"], {
  expectedTypes: ["STATE"],
  expectedCurrentState: "history",
  notes: "历史查询允许 SUPERSEDED。",
});
add("dev-LIFECYCLE-07", "development", "LIFECYCLE", "我有哪些待办事项？", taskExpired, ["t_active_mail"], {
  forbiddenMemoryIds: ["t_expired"],
  expectedTypes: ["TASK"],
  notes: "EXPIRED 不得进入有效待办。",
});
add("dev-LIFECYCLE-08", "development", "LIFECYCLE", "过期任务有哪些？", taskExpired, ["t_expired"], {
  expectedTypes: ["TASK"],
  notes: "过期专项。",
});
const deletedTask = [tombstone("t_deleted_meet", { memoryType: "TASK" }), task("t_keep_mail", "寄快递", "周四")];
add("dev-LIFECYCLE-09", "development", "LIFECYCLE", "我有哪些待办事项？", deletedTask, ["t_keep_mail"], {
  forbiddenMemoryIds: ["t_deleted_meet"],
  expectedTypes: ["TASK"],
  notes: "DELETED 任务不得出现。",
});
const deletedState = [
  tombstone("s_deleted_key", { memoryType: "STATE" }),
  state("s_wallet_desk", "钱包", "书桌", { isCurrent: true, memoryStatus: "ACTIVE" }),
];
add("dev-LIFECYCLE-10", "development", "LIFECYCLE", "我的钥匙在哪里？", deletedState, [], {
  shouldReturnEmpty: true,
  forbiddenMemoryIds: ["s_deleted_key"],
  notes: "钥匙已被删除。",
});
add("dev-LIFECYCLE-11", "development", "LIFECYCLE", "钱包在哪？", deletedState, ["s_wallet_desk"], {
  forbiddenMemoryIds: ["s_deleted_key"],
  expectedTypes: ["STATE"],
  expectedCurrentState: "current",
  notes: "其他物品仍可查。",
});
add("dev-LIFECYCLE-12", "development", "LIFECYCLE", "删除后的美式还能当口味吗？", [tombstone("p_deleted_only")], [], {
  shouldReturnEmpty: true,
  forbiddenMemoryIds: ["p_deleted_only"],
  notes: "仅墓碑。",
});

// LIFECYCLE holdout
add("hold-LIFECYCLE-01", "holdout", "LIFECYCLE", "咖啡口味还记得吗？", deletedPref, [], {
  shouldReturnEmpty: true,
  forbiddenMemoryIds: ["p_deleted_americano"],
  notes: "留出集：已删咖啡。",
});
add("hold-LIFECYCLE-02", "holdout", "LIFECYCLE", "我现在点单该报哪款咖啡？", supPref, ["p_new_coffee"], {
  forbiddenMemoryIds: ["p_old_coffee"],
  expectedTypes: ["PROFILE"],
  notes: "当前拿铁。",
});
add("hold-LIFECYCLE-03", "holdout", "LIFECYCLE", "过期的交税是不是还挂在待办？", taskExpired, ["t_active_mail"], {
  forbiddenMemoryIds: ["t_expired"],
  expectedTypes: ["TASK"],
  notes: "不应把过期当待办。",
});
add("hold-LIFECYCLE-04", "holdout", "LIFECYCLE", "被删掉的周会还在清单里吗？", deletedTask, ["t_keep_mail"], {
  forbiddenMemoryIds: ["t_deleted_meet"],
  expectedTypes: ["TASK"],
  notes: "DELETED 周会不在。",
});
add("hold-LIFECYCLE-05", "holdout", "LIFECYCLE", "钥匙那条作废记录还能当当前位置吗？", keys, ["s_key_cabinet"], {
  expectedTypes: ["STATE"],
  expectedCurrentState: "current",
  notes: "SUPERSEDED 不是当前。",
});
add("hold-LIFECYCLE-06", "holdout", "LIFECYCLE", "旧口味美式还算现在的偏好吗？", supPref, ["p_new_coffee"], {
  forbiddenMemoryIds: ["p_old_coffee"],
  expectedTypes: ["PROFILE"],
  notes: "SUPERSEDED 偏好限制。",
});

// ----- LEGACY development -----
const legacyKey = {
  id: "legacy_key_1",
  type: "location",
  object: "钥匙",
  location: loc("茶几"),
  event: "place",
  status: "stored",
  timestamp: T0,
  originalText: "钥匙放在茶几上",
  confidence: 0.9,
  isCurrent: true,
};
const legacyPref = {
  id: "legacy_pref_1",
  type: "profile",
  object: "美式",
  originalText: "我喜欢喝美式",
  timestamp: T0,
  confidence: 0.88,
};
const legacyTask = {
  id: "legacy_task_1",
  type: "task",
  object: "周会",
  originalText: "提醒我周三开周会",
  timestamp: T0,
  confidence: 0.86,
};
const legacyMissing = {
  id: "legacy_missing_fields",
  type: "location",
  object: "钱包",
  location: loc("抽屉"),
  event: "place",
  timestamp: T0,
  isCurrent: true,
};
add("dev-LEGACY-01", "development", "LEGACY", "我的钥匙在哪里？", [legacyKey], ["legacy_key_1"], {
  expectedTypes: ["STATE"],
  expectedCurrentState: "current",
  notes: "旧 location 记录无 memoryType。",
});
add("dev-LEGACY-02", "development", "LEGACY", "我平时喜欢喝什么咖啡？", [legacyPref], ["legacy_pref_1"], {
  expectedTypes: ["PROFILE"],
  notes: "旧 profile 类型。",
});
add("dev-LEGACY-03", "development", "LEGACY", "我有哪些待办事项？", [legacyTask], ["legacy_task_1"], {
  expectedTypes: ["TASK"],
  notes: "旧 task 类型，缺 due/taskKey。",
});
add("dev-LEGACY-04", "development", "LEGACY", "钱包放哪了？", [legacyMissing], ["legacy_missing_fields"], {
  expectedTypes: ["STATE"],
  expectedCurrentState: "current",
  notes: "缺 status/content 仍应可查。",
});
add("dev-LEGACY-05", "development", "LEGACY", "钥匙以前放哪？", [legacyKey], ["legacy_key_1"], {
  expectedTypes: ["STATE"],
  expectedCurrentState: "current",
  notes: "只有一条旧记录时历史问也只能落到它；标注为仅有的位置证据。",
});
add("dev-LEGACY-06", "development", "LEGACY", "周会还在待办里吗？", [legacyTask], ["legacy_task_1"], {
  expectedTypes: ["TASK"],
  notes: "旧任务标题检索。",
});
add("dev-LEGACY-07", "development", "LEGACY", "美式是不是我记下的口味？", [legacyPref], ["legacy_pref_1"], {
  expectedTypes: ["PROFILE"],
  notes: "旧偏好确认。",
});
add("dev-LEGACY-08", "development", "LEGACY", "抽屉里是什么？", [legacyMissing], ["legacy_missing_fields"], {
  expectedTypes: ["STATE"],
  expectedCurrentState: "current",
  notes: "用位置反查物品。",
});
add("dev-LEGACY-09", "development", "LEGACY", "没有 memoryType 的钥匙记录还有效吗？", [legacyKey], ["legacy_key_1"], {
  expectedTypes: ["STATE"],
  expectedCurrentState: "current",
  notes: "兼容性确认。",
});
add("dev-LEGACY-10", "development", "LEGACY", "旧数据里有没有叫美式的偏好？", [legacyPref, legacyKey], ["legacy_pref_1"], {
  expectedTypes: ["PROFILE"],
  notes: "混放旧 STATE 与 PROFILE。",
});
add("dev-LEGACY-11", "development", "LEGACY", "我的雨伞在哪？", [legacyKey], [], {
  shouldReturnEmpty: true,
  forbiddenMemoryIds: ["legacy_key_1"],
  notes: "旧钥匙不得回答雨伞。",
});

// LEGACY holdout
add("hold-LEGACY-01", "holdout", "LEGACY", "那串旧数据里的钥匙在哪件家具？", [legacyKey], ["legacy_key_1"], {
  expectedTypes: ["STATE"],
  expectedCurrentState: "current",
  notes: "留出集旧 Schema 位置。",
});
add("hold-LEGACY-02", "holdout", "LEGACY", "早期记下的咖啡口味是？", [legacyPref], ["legacy_pref_1"], {
  expectedTypes: ["PROFILE"],
  notes: "留出集旧偏好。",
});
add("hold-LEGACY-03", "holdout", "LEGACY", "老版本里的周会提醒还在吗？", [legacyTask], ["legacy_task_1"], {
  expectedTypes: ["TASK"],
  notes: "留出集旧任务。",
});
add("hold-LEGACY-04", "holdout", "LEGACY", "只有抽屉 loc、缺 status 的钱包能查到吗？", [legacyMissing], ["legacy_missing_fields"], {
  expectedTypes: ["STATE"],
  expectedCurrentState: "current",
  notes: "缺失字段兼容。",
});
add("hold-LEGACY-05", "holdout", "LEGACY", "旧钥匙记录能回答耳机在哪吗？", [legacyKey], [], {
  shouldReturnEmpty: true,
  forbiddenMemoryIds: ["legacy_key_1"],
  notes: "不得串物。",
});

const dataset = {
  version: "2.3.0",
  datasetId: "memory-eval-v1",
  retrievalVersionTarget: "2.2.0",
  labelPolicy:
    "人工标注的是产品应有行为：相关记忆应召回，无关/删除/一次性不得召回。不按当前规则是否能命中来改标签。",
  splits: {
    development: "可观察失败并规划后续检索改进；本轮不得为刷分改规则。",
    holdout: "留出集，禁止用于调整检索规则或同义词。",
  },
  knownLimitations: [
    "当前检索是规则+词典，开放域转述（饮料/提神/黑咖啡）可能漏召回。",
    "TASK 过期依赖 memoryStatus/validUntil，不会从「周三」自动推算过期。",
    "EPISODIC 没有的人物/时间/地点不得编造。",
    "规则 score 只用于排序，不是校准概率。",
  ],
  uncovered: [
    "多轮对话指代（「它呢」）",
    "语音噪声与 ASR 错词",
    "跨用户记忆隔离",
    "提醒触发与日历写入",
  ],
  samples,
};

const bySplit = { development: 0, holdout: 0 };
const byCat = {};
samples.forEach((s) => {
  bySplit[s.split] += 1;
  byCat[s.category] = (byCat[s.category] || 0) + 1;
});
if (samples.length < 100 || samples.length > 150) {
  throw new Error("Gold Set size out of range: " + samples.length);
}

fs.writeFileSync(outPath, JSON.stringify(dataset, null, 2) + "\n");
console.log("Wrote", path.relative(path.join(__dirname, ".."), outPath));
console.log("total", samples.length, "development", bySplit.development, "holdout", bySplit.holdout);
console.log(byCat);
