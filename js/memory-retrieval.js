/**
 * Memory Hook V2.6 — Evidence-based Memory Retrieval
 *
 * Rule retrieval for PROFILE / TASK / STATE / EPISODIC.
 * Does not rewrite parseMemories or resolveStates.
 * Does not mutate the memory store.
 * score is a transparent rule score, not a calibrated probability.
 *
 * V1 Current / History location queries stay in retrieve(); this module is the
 * typed retrieval layer those queries can also call directly.
 */
(function (root) {
  "use strict";

  var RETRIEVAL_VERSION = "2.6.0";
  var MIN_SCORE = 24;
  var MIN_UNKNOWN_SCORE = 36;
  var MAX_RESULTS = 8;

  var STOPWORDS = {
    我: 1,
    你: 1,
    的: 1,
    了: 1,
    吗: 1,
    呢: 1,
    啊: 1,
    吧: 1,
    是: 1,
    有: 1,
    和: 1,
    或: 1,
    在: 1,
    到: 1,
    把: 1,
    被: 1,
    请: 1,
    问: 1,
    一下: 1,
    哪些: 1,
    什么: 1,
    怎么: 1,
    哪里: 1,
    哪儿: 1,
    哪: 1,
    请问: 1,
    帮我: 1,
    告诉我: 1,
    平时: 1,
    现在: 1,
    目前: 1,
    这个: 1,
    那个: 1,
    相关: 1,
    记忆: 1,
  };

  var SYNONYM_GROUPS = [
    ["咖啡", "美式", "拿铁", "卡布奇诺", "浓缩", "手冲", "黑咖啡", "饮品", "一杯", "饮料"],
    ["绿茶", "茶", "茶类"],
    ["喜欢", "偏好", "习惯", "爱喝"],
    ["待办", "任务", "事项", "提醒", "todo", "清单"],
    ["钥匙", "钥匙串"],
    ["周会", "例会", "开会", "开的会"],
    ["位置", "放哪", "在哪", "在哪里"],
    ["简洁", "短", "短一点", "收着", "收着点"],
    ["详细", "细", "密", "密一点", "展开", "写细"],
    ["吃饭", "聚餐", "火锅", "那顿", "那顿饭"],
    ["搬家", "搬运", "扛沙发"],
    ["打电话", "去电", "客户"],
    ["寄快递", "邮包", "快递"],
    ["预算", "预算案", "预算讨论"],
  ];

  var LEXICON = [
    "美式",
    "拿铁",
    "咖啡",
    "黑咖啡",
    "饮品",
    "饮料",
    "绿茶",
    "茶类",
    "喜欢",
    "偏好",
    "习惯",
    "周会",
    "例会",
    "待办",
    "任务",
    "事项",
    "清单",
    "钥匙",
    "茶几",
    "玄关柜",
    "简洁",
    "详细",
    "周报",
    "开会",
    "风格",
    "客户",
    "电话",
    "去电",
    "截止",
    "过期",
    "预算",
    "拉面",
    "火锅",
    "聚餐",
    "搬家",
    "搬运",
    "面试",
    "议题",
    "预算案",
    "项目",
    "耳机",
    "雨伞",
    "寄快递",
    "邮包",
  ];

  var GENERIC_PREDICATES = {
    prefers: 1,
    prefers_in_scope: 1,
    task: 1,
    scheduled_on: 1,
    happened: 1,
    notes: 1,
    location: 1,
    remembers: 1,
    named: 1,
    borrower: 1,
    holder: 1,
    state: 1,
  };

  var PROFILE_LIST_NOISE = {
    喜欢: 1,
    偏好: 1,
    习惯: 1,
    风格: 1,
    口味: 1,
    爱喝: 1,
    爱吃: 1,
  };

  function schema() {
    return root.MemoryHookSchema;
  }

  function cloneJson(value) {
    if (value == null || typeof value !== "object") return value;
    try {
      return JSON.parse(JSON.stringify(value));
    } catch (_err) {
      return value;
    }
  }

  function snapshotStore(memories) {
    try {
      return JSON.stringify(memories || []);
    } catch (_err) {
      return "";
    }
  }

  function helpersOf(options) {
    return (options && options.helpers) || {};
  }

  function sameEntity(a, b, options) {
    var h = helpersOf(options);
    if (typeof h.sameEntity === "function") return h.sameEntity(a, b);
    if (typeof h.objectsMatch === "function") return h.objectsMatch(a, b);
    var x = String(a || "").toLowerCase().replace(/\s+/g, "");
    var y = String(b || "").toLowerCase().replace(/\s+/g, "");
    return !!x && !!y && (x === y || x.indexOf(y) >= 0 || y.indexOf(x) >= 0);
  }

  function nowMs(options) {
    if (options && options.now != null) {
      var d = new Date(options.now);
      if (!isNaN(d.getTime())) return d.getTime();
    }
    return Date.now();
  }

  function typeOf(memory) {
    var S = schema();
    if (S && typeof S.inferMemoryType === "function") return S.inferMemoryType(memory);
    if (memory && memory.memoryType) return memory.memoryType;
    if (memory && (memory.type === "location" || memory.type === "lending" || memory.type === "possession")) {
      return "STATE";
    }
    if (memory && memory.type === "profile") return "PROFILE";
    if (memory && memory.type === "task") return "TASK";
    if (memory && memory.type === "episode") return "EPISODIC";
    return "EPISODIC";
  }

  function statusOf(memory, options) {
    if (!memory) return "ACTIVE";
    if (memory.memoryStatus === "DELETED" || memory.deleted === true) return "DELETED";
    if (memory.memoryStatus === "SUPERSEDED" || memory.memoryStatus === "EXPIRED" || memory.memoryStatus === "ACTIVE") {
      if (memory.memoryStatus === "ACTIVE" && isExpiredTask(memory, options)) return "EXPIRED";
      return memory.memoryStatus;
    }
    if (memory.isCurrent === false && typeOf(memory) === "STATE") return "SUPERSEDED";
    if (isExpiredTask(memory, options)) return "EXPIRED";
    return "ACTIVE";
  }

  function isExpiredTask(memory, options) {
    if (!memory) return false;
    if (memory.memoryStatus === "EXPIRED") return true;
    if (typeOf(memory) !== "TASK") return false;
    if (!memory.validUntil) return false;
    var until = new Date(memory.validUntil).getTime();
    return isFinite(until) && until < nowMs(options);
  }

  function isDeleted(memory) {
    return !!(memory && (memory.memoryStatus === "DELETED" || memory.deleted === true));
  }

  function hasTag(memory, tag) {
    var tags = (memory && memory.tags) || [];
    for (var i = 0; i < tags.length; i++) {
      if (String(tags[i]) === tag) return true;
    }
    return false;
  }

  function locationDisplay(loc) {
    if (!loc) return "";
    if (typeof loc === "string") return loc;
    if (loc.raw) return String(loc.raw);
    if (Array.isArray(loc.hierarchy)) return loc.hierarchy.filter(Boolean).join("");
    return "";
  }

  function valueText(value) {
    if (value == null) return "";
    if (typeof value === "string" || typeof value === "number") return String(value);
    return locationDisplay(value);
  }

  function displayContent(memory) {
    var kind = typeOf(memory);
    var objectText = valueText(memory && memory.objectValue) || valueText(memory && memory.object);
    if (kind === "PROFILE") {
      return objectText ? "喜欢" + objectText : valueText(memory && memory.content);
    }
    if (kind === "TASK") {
      var title = valueText(memory && memory.subject) || objectText;
      var due = valueText(memory && memory.due);
      if (title && due && title !== due) return title + " · " + due;
      return title || due || valueText(memory && memory.content);
    }
    if (kind === "STATE") {
      var obj = valueText(memory && memory.object) || valueText(memory && memory.subject);
      var place = locationDisplay(memory && memory.location) || valueText(memory && memory.person);
      if (obj && place) return obj + "在" + place;
      return place || obj || valueText(memory && memory.content);
    }
    return (
      valueText(memory && memory.content) ||
      objectText ||
      valueText(memory && memory.subject) ||
      ""
    );
  }

  function fieldMap(memory) {
    return {
      subject: valueText(memory && memory.subject),
      predicate: valueText(memory && memory.predicate),
      object: valueText(memory && memory.object),
      objectValue: valueText(memory && memory.objectValue),
      content: valueText(memory && memory.content),
      due: valueText(memory && memory.due),
      taskKey: valueText(memory && memory.taskKey),
      person: valueText(memory && memory.person),
      event: valueText(memory && memory.event),
      location: locationDisplay(memory && memory.location),
      tags: ((memory && memory.tags) || []).join(" "),
    };
  }

  function synonymBucket(term) {
    var t = String(term || "");
    if (!t) return null;
    for (var i = 0; i < SYNONYM_GROUPS.length; i++) {
      var group = SYNONYM_GROUPS[i];
      for (var j = 0; j < group.length; j++) {
        if (t === group[j] || t.indexOf(group[j]) >= 0 || group[j].indexOf(t) >= 0) {
          return group;
        }
      }
    }
    return null;
  }

  function expandTerm(term) {
    var out = [term];
    var group = synonymBucket(term);
    if (!group) return out;
    for (var i = 0; i < group.length; i++) {
      if (out.indexOf(group[i]) < 0) out.push(group[i]);
    }
    return out;
  }

  function tokenize(text) {
    var s = String(text || "")
      .replace(/[？?。！!，,、]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    var found = {};
    var i;
    for (i = 0; i < LEXICON.length; i++) {
      if (s.indexOf(LEXICON[i]) >= 0) found[LEXICON[i]] = true;
    }
    var week = s.match(/周[一二三四五六日天]|星期[一二三四五六日天]/g) || [];
    for (i = 0; i < week.length; i++) found[week[i]] = true;
    var compact = s
      .replace(/的那[张把副条件档单个件]/g, " ")
      .replace(/那[张把副条件档单个件]/g, " ")
      .replace(/的那个/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    var parts = compact.split(/\s+/);
    var p;
    for (p = 0; p < parts.length; p++) {
      var chunk = parts[p].replace(/\s+/g, "");
      for (i = 0; i < chunk.length; ) {
        var hit = false;
        for (var n = 6; n >= 2; n--) {
          var piece = chunk.slice(i, i + n);
          if (!piece || STOPWORDS[piece]) {
            if (piece) {
              i += piece.length;
              hit = true;
              break;
            }
          }
          if (piece.length >= 2 && !STOPWORDS[piece]) {
            found[piece] = true;
            i += n;
            hit = true;
            break;
          }
        }
        if (!hit) i += 1;
      }
      for (i = 0; i < chunk.length - 1; i++) {
        if (chunk[i + 1] === "子" || chunk[i + 1] === "儿") {
          found[chunk.slice(i, i + 2)] = true;
        }
      }
    }
    return Object.keys(found).filter(function (t) {
      return t && !STOPWORDS[t] && t.length >= 2;
    });
  }

  function compactText(s) {
    return String(s || "").replace(/\s+/g, "");
  }

  function memoryEntityText(memory) {
    return compactText(
      valueText(memory && memory.object) +
        " " +
        valueText(memory && memory.subject) +
        " " +
        valueText(memory && memory.taskKey)
    );
  }

  function queryModifiers(s) {
    var text = compactText(s);
    var mods = [];
    var colors = text.match(/[红黑白蓝绿黄粉灰]/g) || [];
    var i;
    for (i = 0; i < colors.length; i++) {
      if (mods.indexOf(colors[i]) < 0) mods.push(colors[i]);
    }
    if (/降噪/.test(text)) mods.push("降噪");
    if (/有线|带线/.test(text)) mods.push("有线");
    if (/无线|蓝牙/.test(text)) mods.push("无线");
    return mods;
  }

  function blobHasModifier(blob, mod) {
    var s = compactText(blob);
    if (mod === "有线") return /有线|带线/.test(s);
    if (mod === "无线") return /无线|蓝牙/.test(s);
    return s.indexOf(mod) >= 0;
  }

  function entityOverlapRatio(queryEnt, memoryEnt) {
    var q = compactText(queryEnt).replace(/[的了呢吗啊把副张条个]/g, "");
    var m = compactText(memoryEnt);
    if (!q || !m) return 0;
    if (m.indexOf(q) >= 0 || q.indexOf(m) >= 0) return 1;
    var stem = q.replace(/[子儿]$/, "");
    if (stem && stem !== q) {
      if (stem === "牌") return /^.牌$/.test(m) ? 1 : 0;
      if (m.indexOf(stem) >= 0) return 1;
    }
    if (q.length <= 2) return 0;
    var gramHits = 0;
    var gramTotal = 0;
    var charHits = 0;
    var charTotal = 0;
    var i;
    for (i = 0; i <= q.length - 2; i++) {
      var two = q.slice(i, i + 2);
      if (STOPWORDS[two]) continue;
      gramTotal += 1;
      if (m.indexOf(two) >= 0) gramHits += 1;
    }
    for (i = 0; i < q.length; i++) {
      if (STOPWORDS[q[i]]) continue;
      charTotal += 1;
      if (m.indexOf(q[i]) >= 0) charHits += 1;
    }
    var gram = gramTotal ? gramHits / gramTotal : 0;
    var chars = charTotal ? charHits / charTotal : 0;
    return gram >= chars ? gram : chars >= 0.6 ? chars : gram;
  }

  function entitiesCompatible(queryEnt, memoryEnt) {
    return entityOverlapRatio(queryEnt, memoryEnt) >= 0.5;
  }

  function queryExclusions(s) {
    var text = String(s || "");
    var out = [];
    var re = /(?:不是|除了)([^，,。？?的了呢吗\s]{1,8})/g;
    var m;
    while ((m = re.exec(text))) {
      var ent = compactText(m[1]).replace(/那[张把副条件档单个件]?/, "");
      if (ent) out.push(ent);
    }
    return out;
  }

  function demonstrativeNouns(s) {
    var text = String(s || "");
    var out = [];
    var re = /[那这](?:[张把副条件档单]|件(?!事))([^，,。？?的了呢吗\s在放收挂贴还现]{1,6})/g;
    var m;
    while ((m = re.exec(text))) {
      var ent = compactText(m[1]);
      if (ent) out.push(ent);
    }
    return out;
  }

  function isBrandQuery(s) {
    return /什么牌子|啥牌子|哪家品牌/.test(String(s || ""));
  }

  function relatedEntityCands(s) {
    var m = String(s || "").match(/([\u4e00-\u9fff]{1,3})相关/);
    return m && m[1] ? [m[1]] : [];
  }

  function bestEntityRatio(intent, memory) {
    var q = compactText(intent && intent.raw);
    if (isBrandQuery(q)) return 0;
    var parts = [
      valueText(memory && memory.object),
      valueText(memory && memory.subject),
      valueText(memory && memory.taskKey),
    ]
      .map(compactText)
      .filter(function (p) {
        return p && p !== "user";
      });
    var best = 0;
    var cands = [intent && intent.askedItem, intent && intent.object]
      .concat((intent && intent.tokens) || [])
      .concat(demonstrativeNouns(intent && intent.raw))
      .concat(relatedEntityCands(intent && intent.raw));
    var i;
    var p;
    for (i = 0; i < cands.length; i++) {
      var cand = compactText(cands[i] || "");
      if (!cand || cand.length > 8) continue;
      for (p = 0; p < parts.length; p++) {
        var ratio = entityOverlapRatio(cand, parts[p]);
        if (ratio > best) best = ratio;
      }
    }
    for (p = 0; p < parts.length; p++) {
      var mem = parts[p];
      var maxLen = Math.min(4, mem.length);
      var len;
      for (len = maxLen; len >= 2; len--) {
        for (i = 0; i <= mem.length - len; i++) {
          var piece = mem.slice(i, i + len);
          if (!piece || STOPWORDS[piece]) continue;
          if (q.indexOf(piece) >= 0) {
            var viaMem = len / Math.max(mem.length, 1);
            if (viaMem > best) best = viaMem;
          }
        }
      }
    }
    var content = compactText(valueText(memory && memory.content));
    var memKind = typeOf(memory);
    if (content && (memKind === "TASK" || memKind === "EPISODIC")) {
      for (i = 0; i <= q.length - 2; i++) {
        var qtwo = q.slice(i, i + 2);
        if (!qtwo || STOPWORDS[qtwo] || PROFILE_LIST_NOISE[qtwo] || /周[一二三四五六日天]|提醒|什么|牌子|喜欢/.test(qtwo)) continue;
        if (content.indexOf(qtwo) >= 0 && best < 0.5) best = 0.5;
      }
    }
    return best;
  }

  function assertedPlace(s) {
    var text = String(s || "");
    if (/还是已经|还是挪|已经挪走/.test(text)) return "";
    if (!/还成立|还在不|这句话/.test(text) && !/还在.{2,}/.test(text)) return "";
    if (/还在哪|还在不|还在吗/.test(text) && !/还在[^？?。！!，,、—\-]{2,}/.test(text.replace(/还在哪|还在不|还在吗/g, ""))) {
      return "";
    }
    var m = text.match(/还在([^？?。！!，,、—\-这句话]{2,12})/);
    if (!m) return "";
    var place = compactText(m[1]).replace(/这句话.*/, "").replace(/现在还成立.*/, "");
    if (/^哪|^吗|^不|^那儿|^那里|^这边|^这儿/.test(place) || place.length < 2) return "";
    return place;
  }

  function isReverseLocationQuery(s) {
    return /里是什么|里面有什么|里面放的|那有什么/.test(String(s || ""));
  }

  function isAmbiguousTaskQuery(intent, memories) {
    var s = (intent && intent.raw) || "";
    if (!/那件事|哪一件|具体是哪件/.test(s)) return false;
    var asked = compactText((intent && (intent.askedItem || intent.object)) || "");
    asked = asked.replace(/那件事|具体是哪件|哪一件|还在吗/g, "");
    if (asked && asked.length >= 2 && asked.length <= 6 && !/周[一二三四五六日天]/.test(asked)) return false;
    var list = Array.isArray(memories) ? memories : [];
    var hits = 0;
    var i;
    for (i = 0; i < list.length; i++) {
      if (!list[i] || isDeleted(list[i]) || typeOf(list[i]) !== "TASK") continue;
      if (bestEntityRatio(intent, list[i]) >= 0.5) hits += 1;
    }
    if (hits === 1 && !/具体是哪件|哪一件/.test(s)) return false;
    return true;
  }

  function memoryEntityConflicts(intent, memory, options) {
    var memEnt = memoryEntityText(memory);
    var mods = (intent && intent.modifiers) || [];
    var blob = memEnt + valueText(memory && memory.content);
    var i;
    var excludedEarly = queryExclusions(intent && intent.raw);
    var excludedBlob = excludedEarly.join("");
    for (i = 0; i < mods.length; i++) {
      if (excludedBlob && excludedBlob.indexOf(mods[i]) >= 0) continue;
      if (/[红黑白蓝绿黄粉灰]/.test(mods[i]) && /[红黑白蓝绿黄粉灰]/.test(blob) && blob.indexOf(mods[i]) < 0) {
        return true;
      }
      if ((mods[i] === "降噪" || mods[i] === "有线" || mods[i] === "无线") && !blobHasModifier(blob, mods[i])) {
        if (/耳机|锁/.test(blob) || /耳机|锁/.test(compactText(intent && intent.raw))) return true;
      }
    }
    var excluded = excludedEarly;
    for (i = 0; i < excluded.length; i++) {
      if (entitiesCompatible(excluded[i], memEnt) || compactText(memEnt).indexOf(compactText(excluded[i])) >= 0) {
        return true;
      }
    }
    if (isReverseLocationQuery(intent && intent.raw)) return false;
    var place = assertedPlace(intent && intent.raw);
    if (place && typeOf(memory) === "STATE") {
      var loc = locationDisplay(memory && memory.location) + valueText(memory && memory.content);
      if (intent.focus !== "history" && (memory.memoryStatus === "SUPERSEDED" || memory.isCurrent === false)) return true;
      if (loc && loc.indexOf(place) < 0 && entityOverlapRatio(place, loc) < 0.5) return true;
    }
    var asked = (intent && intent.askedItem) || "";
    if (!asked && intent && intent.object && compactText(intent.object).length <= 8 && !/[吗呢什么里是]/.test(intent.object)) {
      asked = intent.object;
    }
    if (!asked) {
      var nouns = demonstrativeNouns(intent && intent.raw);
      if (nouns.length) asked = nouns[0];
    }
    if (asked && memEnt && typeOf(memory) === "STATE" && !entitiesCompatible(asked, memEnt) && !sameEntity(asked, memory.object, options)) {
      if (compactText(asked).length >= 2) return true;
    }
    return false;
  }

  function refineIntentWithStore(intent, memories, options) {
    if (!intent) return intent;
    if (intent.kind !== "UNKNOWN") return intent;
    var counts = { PROFILE: 0, TASK: 0, STATE: 0, EPISODIC: 0 };
    var list = Array.isArray(memories) ? memories : [];
    var i;
    for (i = 0; i < list.length; i++) {
      var memory = list[i];
      if (!memory || isDeleted(memory)) continue;
      if (bestEntityRatio(intent, memory) >= 0.5) {
        counts[typeOf(memory)] = (counts[typeOf(memory)] || 0) + 1;
      }
    }
    var best = "UNKNOWN";
    var bestN = 0;
    Object.keys(counts).forEach(function (k) {
      if (counts[k] > bestN) {
        best = k;
        bestN = counts[k];
      }
    });
    if (bestN > 0) intent.kind = best;
    return intent;
  }

  function isAmbiguousEntitySet(intent, memories, options) {
    var q = compactText(intent && (intent.askedItem || intent.object) || "");
    q = q.replace(/[的了呢吗啊把副张条个在]/g, "");
    if (!q || q.length > 4) return false;
    if ((intent.modifiers || []).length) return false;
    var seen = {};
    var list = Array.isArray(memories) ? memories : [];
    var i;
    for (i = 0; i < list.length; i++) {
      var memory = list[i];
      if (!memory || isDeleted(memory) || typeOf(memory) !== "STATE") continue;
      if (statusOf(memory, options) === "DELETED") continue;
      var ent = compactText(valueText(memory.object));
      if (!ent) continue;
      if (ent === q) return false;
      if (ent.indexOf(q) >= 0 || entitiesCompatible(q, ent)) {
        seen[ent] = true;
      }
    }
    return Object.keys(seen).length >= 2;
  }

  function parseTimeConstraint(s) {
    var text = String(s || "");
    var currentOverride = /现在|目前|是不是当前|还是当前|那是当前|还在那|过时了|哪次算当前|算当前|眼下|此刻/.test(text);
    var focus = "current";
    if (!currentOverride && /以前|之前|原来|曾经|历史|最开始|更早|上一站|早先|那一站|进.*以前/.test(text)) {
      focus = "history";
    }
    return {
      focus: focus,
      oldest: focus === "history" && /更早|最开始|最早|早先/.test(text),
      latest: /最近一次|最后一次/.test(text),
      expired: /过期|过了窗口|错过缴费|已经过了有效期|失效/.test(text),
      rescheduled: /改期|往后挪|挪了|改到/.test(text),
      weekdays: text.match(/周[一二三四五六日天]|星期[一二三四五六日天]/g) || [],
    };
  }

  function askedSlotsOf(s) {
    var text = String(s || "");
    return {
      amount: /多少钱|诊费|金额|费用|发票|刷了多少|花了/.test(text),
      place: /地址|哪家店|哪栋楼|房间号|餐厅/.test(text),
      person: /哪位|和谁|谁搭|谁出|请了哪/.test(text),
      clock: /几点|几时/.test(text),
    };
  }

  function hasAmount(memory) {
    var blob = valueText(memory && memory.content) + valueText(memory && memory.objectValue);
    return /[0-9]+(\.[0-9]+)?(元|块|块钱)?/.test(blob) || /钱|元|块|费用|金额/.test(blob);
  }

  function hasPlace(memory) {
    return !!(locationDisplay(memory && memory.location) || /地址|店名|商店|哪家店/.test(valueText(memory && memory.content)));
  }

  function hasPerson(memory) {
    return !!(valueText(memory && memory.person) || /[小老][一-龥]{1,3}/.test(valueText(memory && memory.content)));
  }

  function asksMissingSlot(intent, memory) {
    var s = (intent && intent.raw) || "";
    var slots = (intent && intent.askedSlots) || askedSlotsOf(s);
    var blob = valueText(memory && memory.content) + memoryEntityText(memory);
    if (slots.amount && !hasAmount(memory)) return true;
    if (/哪家店/.test(s) && !/店/.test(blob) && !/店/.test(locationDisplay(memory && memory.location))) return true;
    if (slots.place && !/哪家店/.test(s) && !hasPlace(memory)) return true;
    if (slots.person && !hasPerson(memory)) return true;
    if (slots.clock && !/[0-9点时]/.test(blob) && !memory.due) return true;
    return episodicAsksMissingSlot(intent, memory);
  }

  function isLocationIntent(s) {
    if (/待办|喜欢|偏好|习惯|咖啡|风格|哪次会|会上说/.test(s)) return false;
    var loc = String(s || "").replace(/在哪次/g, "").replace(/安排在哪|排在哪/g, "");
    return /在哪|在哪里|放哪|放哪里|借给谁|搁|贴在|挂着|塞哪|趴哪|眼下|此刻在|哪一层|哪层|在一起|拿到|旁边吗/.test(loc) ||
      isReverseLocationQuery(s);
  }

  function isProfileFactIntent(s) {
    if (looksLikeEatQuery(s)) return true;
    return (
      /喜欢|偏好|习惯|规矩|边界|过敏|避开|不能出现|配料|选座位|靠窗|靠过道|通勤|打车|司机|怎么去|不想看到|什么咖啡|喝什么|风格|口味|饮品|饮料|一杯|点单|点哪|来一杯|提神|茶类|默认选择|默认给我/.test(
        s
      ) ||
      looksLikeStyleQuery(s) ||
      looksLikeNamedQuery(s)
    );
  }

  function isStructuralTaskIntent(s) {
    if (looksLikeStyleQuery(s) && !/挪到|排在|待办|清单/.test(s)) return false;
    return (
      isActiveTodoQuery(s) ||
      isExpiredListQuery(s) ||
      isTaskScheduleQuery(s) ||
      /周几|改期|往后挪|必须办|欠自己|缴费|见老师|该去办|去办哪/.test(s) ||
      /周会|开的会|什么会|寄快递|邮包|去电|打电话|交税/.test(s)
    );
  }

  function isStructuralEpisodicIntent(s) {
    return /上次|上周|那天|那次|最近一次|讨论了|发生了|见了|一起|拍板|议题|火锅|聚餐|那顿|敲定|预算案|吃饭是和谁|和谁吃|哪位|谁搭|出力|面试|搬运|那回/.test(
      s
    );
  }

  function looksLikeEatQuery(s) {
    return /吃什么|爱吃|想吃|吃点/.test(s) && !/喝|咖啡|茶|饮品/.test(s);
  }

  function looksLikeDrinkQuery(s) {
    return /咖啡|美式|拿铁|饮品|饮料|一杯|点单|点哪|来一杯|黑咖啡|茶类|绿茶|提神|口味|喝什么|喝点/.test(s);
  }

  function looksLikeStyleQuery(s) {
    return /风格|表达|发言|纪要|写短|写细|写粗|写得密|收着|简洁|详细|周进展/.test(s);
  }

  function looksLikeNamedQuery(s) {
    return /项目叫|项目名称|项目取|叫什么|取过什么名字|什么名字/.test(s);
  }

  function isProfileQuery(s) {
    return isProfileFactIntent(s);
  }

  function isTaskScheduleQuery(s) {
    return /哪天|星期几|周几|什么时候|排在哪|安排在|挪到|截止日期|改期/.test(s);
  }

  function isActiveTodoQuery(s) {
    return /待办|有哪些|哪些.*事项|什么任务|未完成|手头|还压着|日程|要处理|要办|事没处理|清单|接下来|还有什么事|还剩什么|哪几件|还欠自己/.test(s);
  }

  function isExpiredListQuery(s) {
    return /过期任务|哪些过期|有哪些过期|过了有效期|错过缴费窗口/.test(s);
  }

  function isAskingIfStillTodo(s) {
    return /还算待办|还挂在待办|还要做吗|还要不要列|现在还算待办/.test(s);
  }

  function isTaskQuery(s) {
    return isStructuralTaskIntent(s);
  }

  function isEpisodicQuery(s) {
    return isStructuralEpisodicIntent(s);
  }

  function isStateLocationQuery(s) {
    return isLocationIntent(s) || /钥匙|同一时刻|写了两次|哪次算当前|算当前/.test(s);
  }

  function askedStateItem(s) {
    if (/耳机/.test(s)) return "耳机";
    if (/雨伞/.test(s)) return "雨伞";
    if (/钱包/.test(s)) return "钱包";
    if (/护照/.test(s)) return "护照";
    if (/钥匙/.test(s)) return "钥匙";
    var nouns = demonstrativeNouns(s);
    if (nouns.length) return nouns[0];
    return "";
  }

  function classifyRetrievalIntent(query) {
    var s = String(query || "").trim();
    var time = parseTimeConstraint(s);
    var expiredList = isExpiredListQuery(s);
    var stillTodo = isAskingIfStillTodo(s);
    var expiredFocus = (expiredList && !stillTodo) || (time.expired && /哪些|有哪些|单独/.test(s) && !stillTodo);
    var specificTask = /那单|那条|那档/.test(s) || /那件(?!事)/.test(s);
    var listFocus = (isActiveTodoQuery(s) || stillTodo) && !specificTask && !time.expired;
    var kind = "UNKNOWN";
    if (isStateLocationQuery(s) && !isProfileQuery(s) && !isTaskQuery(s)) {
      kind = "STATE";
    } else if (isProfileQuery(s)) {
      kind = "PROFILE";
    } else if (isTaskQuery(s)) {
      kind = "TASK";
    } else if (isEpisodicQuery(s)) {
      kind = "EPISODIC";
    } else if (/在哪|放哪|借给|位置|搁|贴在|挂着/.test(s)) {
      kind = "STATE";
    } else if (time.focus === "history" && /在|放|搁/.test(s) && !isProfileQuery(s) && !isTaskQuery(s)) {
      kind = "STATE";
    }
    var askedItem = askedStateItem(s);
    var object = s
      .replace(/[？?。！!]/g, "")
      .replace(/我的|我把|帮我/g, "")
      .replace(/在哪里|在哪儿|在哪|放哪里了|放哪了|放哪|搁哪儿|搁哪/g, "")
      .replace(/以前|之前|原来|曾经|现在|目前|早先|眼下|此刻/g, "")
      .replace(/什么东西|有哪些|哪些|什么了|那张|那把|那副/g, "")
      .replace(/^我/, "")
      .trim();
    if (askedItem) object = askedItem;
    else if (object.length > 8 || /[吗呢啊]|什么|里是/.test(object)) object = "";
    else if (object.length > 20) object = "";
    var modifiers = queryModifiers(s);
    return {
      kind: kind,
      focus: time.focus,
      expiredFocus: expiredFocus,
      oldestFocus: time.oldest,
      latestFocus: time.latest,
      rescheduled: time.rescheduled,
      weekdays: time.weekdays,
      listFocus: listFocus,
      specificTarget: specificTask,
      object: object.length && object.length <= 20 ? object : "",
      askedItem: askedItem,
      modifiers: modifiers,
      askedSlots: askedSlotsOf(s),
      tokens: tokenize(s),
      raw: s,
    };
  }

  function isV1LocationQuery(query, parsedIntent) {
    var s = String(query || "").replace(/安排在哪|排在哪/g, "");
    if (parsedIntent && (parsedIntent.wantWhere || parsedIntent.wantWho || parsedIntent.event === "lend")) {
      return true;
    }
    return /在哪|在哪里|放哪|放哪里|借给谁|借给别人/.test(s);
  }

  function fieldHit(haystack, term) {
    if (!haystack || !term) return false;
    var h = String(haystack);
    var t = String(term);
    return h === t || h.indexOf(t) >= 0 || t.indexOf(h) >= 0;
  }

  function matchFields(memory, terms) {
    var fields = fieldMap(memory);
    var matched = [];
    var names = Object.keys(fields);
    var i;
    var j;
    for (i = 0; i < names.length; i++) {
      var name = names[i];
      var value = fields[name];
      if (!value) continue;
      if (name === "predicate" && GENERIC_PREDICATES[value]) continue;
      for (j = 0; j < terms.length; j++) {
        var variants = expandTerm(terms[j]);
        for (var k = 0; k < variants.length; k++) {
          if (fieldHit(value, variants[k])) {
            if (matched.indexOf(name) < 0) matched.push(name);
          }
        }
      }
    }
    return matched;
  }

  function isProfileListQuery(intent) {
    if (!intent || intent.kind !== "PROFILE") return false;
    var extras = (intent.tokens || []).filter(function (term) {
      if (PROFILE_LIST_NOISE[term]) return false;
      var variants = expandTerm(term);
      for (var i = 0; i < variants.length; i++) {
        if (PROFILE_LIST_NOISE[variants[i]]) return false;
      }
      return true;
    });
    return extras.length === 0;
  }

  function hasStrongMatch(matched) {
    for (var i = 0; i < matched.length; i++) {
      if (
        matched[i] === "object" ||
        matched[i] === "objectValue" ||
        matched[i] === "subject" ||
        matched[i] === "due" ||
        matched[i] === "location" ||
        matched[i] === "person" ||
        matched[i] === "taskKey"
      ) {
        return true;
      }
    }
    return false;
  }

  function writeOrderOf(memory) {
    var n = Number(memory && memory.writeOrder);
    return isFinite(n) ? n : 0;
  }

  function timeOf(memory) {
    var t = new Date((memory && (memory.timestamp || memory.updatedAt || memory.createdAt)) || 0).getTime();
    return isFinite(t) ? t : 0;
  }

  function currentMemoryId(memory, options) {
    var state = options && options.currentState;
    if (!state || !memory || !memory.object) return null;
    var keys = Object.keys(state);
    for (var i = 0; i < keys.length; i++) {
      var row = state[keys[i]];
      if (row && row.memoryId && sameEntity(row.object, memory.object, options)) return row.memoryId;
    }
    return null;
  }

  function isCurrentState(memory, options) {
    if (!memory) return false;
    if (typeOf(memory) !== "STATE") return !!memory.isCurrent;
    var cid = currentMemoryId(memory, options);
    if (cid) return cid === memory.id;
    return memory.isCurrent === true;
  }

  function allowStatus(memory, intent, options) {
    var status = statusOf(memory, options);
    if (status === "DELETED") return false;
    if (status === "SUPERSEDED") {
      return intent.focus === "history";
    }
    if (status === "EXPIRED") {
      return intent.kind === "TASK" && intent.expiredFocus;
    }
    return true;
  }

  function drinkFamily(text) {
    var s = String(text || "");
    if (/茶/.test(s) && !/咖啡|美式|拿铁/.test(s)) return "tea";
    if (/咖啡|美式|拿铁|黑咖啡|浓缩|饮品|一杯|提神|点单/.test(s)) return "coffee";
    if (/喝什么|喝点|口味|饮料/.test(s)) return "drink";
    return "";
  }

  function memoryDrinkFamily(memory) {
    return drinkFamily(valueText(memory && memory.objectValue) + valueText(memory && memory.object) + valueText(memory && memory.content));
  }

  function episodicAsksMissingSlot(intent, memory) {
    var s = (intent && intent.raw) || "";
    var blob = [
      valueText(memory && memory.content),
      valueText(memory && memory.object),
      valueText(memory && memory.person),
      locationDisplay(memory && memory.location),
    ].join("");
    if (/地址|餐厅/.test(s) && !/地址|餐厅/.test(blob) && !locationDisplay(memory && memory.location)) return true;
    if (/多少钱|花了/.test(s) && !/钱|元|块|费用/.test(blob)) return true;
    if (/招聘/.test(s) && !/招聘/.test(blob)) return true;
    if (/几点|几时/.test(s) && !/[0-9点时]/.test(blob) && !memory.due) return true;
    return false;
  }

  function reasonFor(hit, intent, rank) {
    var bits = [];
    if (intent.kind !== "UNKNOWN" && hit.memoryType === intent.kind) bits.push("类型匹配 " + hit.memoryType);
    if (hit.matchedFields && hit.matchedFields.length) bits.push("命中字段 " + hit.matchedFields.join("/"));
    if (hit.isCurrent) bits.push("当前状态优先");
    else if (hit.memoryStatus === "SUPERSEDED") bits.push("历史证据");
    if (hit.memoryStatus === "EXPIRED") bits.push("已过期，不作为有效待办");
    if (hit.evidence && hit.evidence.conflict) bits.push("存在并列冲突记忆");
    if (rank === 0) bits.push("排序第一");
    bits.push("规则分数 " + hit.score + "，不是校准概率");
    return bits.join("；");
  }

  function scoreCandidate(memory, intent, options) {
    var kind = typeOf(memory);
    var status = statusOf(memory, options);
    var matched = matchFields(memory, intent.tokens.concat(intent.object ? [intent.object] : []));
    var score = 0;
    var current = isCurrentState(memory, options);
    var qFam = drinkFamily(intent.raw);
    var mFam = memoryDrinkFamily(memory);

    if (intent.kind !== "UNKNOWN" && kind !== intent.kind) {
      return { score: 0, matchedFields: matched, skip: true };
    }
    if (kind === "PROFILE" && hasTag(memory, "one-off")) {
      return { score: 0, matchedFields: [], skip: true };
    }
    if (
      intent.askedItem &&
      kind === "STATE" &&
      memory.object &&
      !sameEntity(intent.askedItem, memory.object, options) &&
      !entitiesCompatible(intent.askedItem, memoryEntityText(memory))
    ) {
      return { score: 0, matchedFields: [], skip: true };
    }
    if (asksMissingSlot(intent, memory)) {
      return { score: 0, matchedFields: [], skip: true };
    }
    if (memoryEntityConflicts(intent, memory, options)) {
      return { score: 0, matchedFields: [], skip: true };
    }
    if (intent.kind === "PROFILE" && looksLikeEatQuery(intent.raw) && memoryDrinkFamily(memory)) {
      return { score: 0, matchedFields: [], skip: true };
    }
    if (intent.kind === "PROFILE" && looksLikeDrinkQuery(intent.raw)) {
      var qFam = drinkFamily(intent.raw);
      var mFam = memoryDrinkFamily(memory);
      if (qFam === "tea" && mFam === "coffee") return { score: 0, matchedFields: [], skip: true };
      if (qFam === "coffee" && mFam === "tea") return { score: 0, matchedFields: [], skip: true };
    }

    var entityRatio = bestEntityRatio(intent, memory);
    if (entityRatio >= 0.5 && matched.indexOf("object") < 0) matched.push("object");
    if (intent.kind === "UNKNOWN" && entityRatio < 0.5 && !hasStrongMatch(matched)) {
      return { score: 0, matchedFields: matched, skip: true };
    }

    if (intent.weekdays && intent.weekdays.length >= 2 && kind === "TASK") {
      var due = valueText(memory.due) + valueText(memory.object);
      var weekdayHit = intent.weekdays.some(function (w) {
        return due.indexOf(w) >= 0 || due.indexOf(w.replace("星期", "周")) >= 0;
      });
      if (!weekdayHit && intent.listFocus) {
        return { score: 0, matchedFields: matched, skip: true };
      }
      if (weekdayHit) score += 20;
    }

    if (intent.kind === "TASK" && intent.listFocus) {
      if (kind === "TASK" && status === "ACTIVE") score += 40;
      else if (kind === "TASK" && status === "EXPIRED" && intent.expiredFocus) score += 32;
    }
    if (intent.kind === "TASK" && intent.expiredFocus && kind === "TASK" && status === "EXPIRED" && !intent.listFocus) {
      score += 32;
    }
    if (intent.kind === "TASK" && entityRatio >= 0.5 && kind === "TASK") {
      score += 16;
    }
    if (intent.kind === "TASK" && intent.specificTarget && kind === "TASK") {
      if (entityRatio < 0.4 && matched.indexOf("subject") < 0 && matched.indexOf("taskKey") < 0) {
        return { score: 0, matchedFields: matched, skip: true };
      }
    }

    if (intent.kind === "PROFILE" && kind === "PROFILE" && status === "ACTIVE") {
      var pblob = valueText(memory.content) + memoryEntityText(memory) + valueText(memory.predicate);
      if (/过敏|避开|配料|不能出现|不想看到/.test(intent.raw) && /过敏|避开|不放|不能|avoids/.test(pblob)) {
        score += 36;
        if (matched.indexOf("object") < 0) matched.push("object");
      }
      if (/规矩|边界|打扰|艾特/.test(intent.raw) && /消息|电话|回/.test(pblob)) {
        score += 36;
        if (matched.indexOf("object") < 0) matched.push("object");
      }
      if (/通勤|打车|司机/.test(intent.raw) && /地铁|通勤|打车/.test(pblob)) {
        score += 36;
        if (matched.indexOf("object") < 0) matched.push("object");
      }
      if (/座位|靠窗|靠过道/.test(intent.raw) && /窗|座位/.test(pblob)) {
        score += 36;
        if (matched.indexOf("object") < 0) matched.push("object");
      }
      if (looksLikeNamedQuery(intent.raw) && memory.predicate === "named") {
        score += 50;
        if (matched.indexOf("object") < 0) matched.push("object");
      }
      if (looksLikeDrinkQuery(intent.raw) && memoryDrinkFamily(memory) && (qFam === mFam || qFam === "drink" || !qFam)) {
        score += 36;
        if (matched.indexOf("object") < 0) matched.push("object");
      }
      if (looksLikeStyleQuery(intent.raw)) {
        var scopeBlob = ((memory.tags || []).join(" ") + " " + valueText(memory.subject)).replace(/\s+/g, "");
        if (/开会|例会|纪要|发言/.test(intent.raw) && /开会/.test(scopeBlob)) score += 24;
        if (/周报|周进展/.test(intent.raw) && /周报/.test(scopeBlob)) score += 24;
      }
    }

    if (intent.kind === "STATE" && kind === "STATE" && /算当前|同一时刻|写了两次/.test(intent.raw) && current) {
      score += 40;
    }

    if (intent.kind === "PROFILE" && isProfileListQuery(intent) && kind === "PROFILE" && status === "ACTIVE") {
      score += 40;
    } else if (matched.length) {
      if (kind === intent.kind) score += 40;
      if (matched.indexOf("object") >= 0 || matched.indexOf("objectValue") >= 0) score += 30;
      else if (matched.indexOf("subject") >= 0 || matched.indexOf("taskKey") >= 0) score += 24;
      else if (matched.indexOf("due") >= 0 || matched.indexOf("location") >= 0 || matched.indexOf("person") >= 0) {
        score += 20;
      } else score += 10;
      if (matched.indexOf("content") >= 0 && matched.length === 1) score -= 4;
    } else if (
      score < MIN_SCORE &&
      !(
        intent.kind === "TASK" &&
        intent.listFocus &&
        kind === "TASK" &&
        (status === "ACTIVE" || (status === "EXPIRED" && intent.expiredFocus))
      )
    ) {
      return { score: 0, matchedFields: matched, skip: true };
    }

    if (
      intent.kind === "PROFILE" &&
      !isProfileListQuery(intent) &&
      !hasStrongMatch(matched) &&
      !looksLikeDrinkQuery(intent.raw) &&
      !looksLikeStyleQuery(intent.raw) &&
      !looksLikeNamedQuery(intent.raw)
    ) {
      return { score: 0, matchedFields: matched, skip: true };
    }

    if (kind === "STATE") {
      if (intent.object && memory.object && sameEntity(intent.object, memory.object, options)) score += 20;
      else if (entityRatio >= 0.5) score += 18;
      if (matched.indexOf("location") >= 0) score += 16;
      if (current && intent.focus !== "history") score += 25;
      if (!current && intent.focus === "history") score += 18;
      if (!current && intent.focus === "current") score -= 8;
      if (intent.oldestFocus && !current) score += 12;
      if (intent.latestFocus && current) score += 12;
    }

    if (status === "ACTIVE") score += 8;
    if (status === "EXPIRED" && intent.kind === "TASK" && !intent.expiredFocus) score -= 30;
    if (status === "SUPERSEDED" && intent.focus !== "history") score -= 12;

    return {
      score: score,
      matchedFields: matched,
      skip: score <= 0,
      isCurrent: current,
      memoryStatus: status,
    };
  }

  function detectConflicts(hits) {
    var groups = {};
    hits.forEach(function (hit) {
      if (hit.memoryType !== "PROFILE" || hit.memoryStatus !== "ACTIVE") return;
      var key = String(hit._predicate || "prefers") + "\u001f" + String(hit._subject || "user");
      groups[key] = groups[key] || [];
      groups[key].push(hit);
    });
    Object.keys(groups).forEach(function (key) {
      var list = groups[key];
      var values = {};
      list.forEach(function (hit) {
        values[hit.evidence.displayValue || hit.content] = true;
      });
      if (Object.keys(values).length > 1) {
        list.forEach(function (hit) {
          hit.evidence.conflict = true;
        });
      }
    });
  }

  function sortHits(a, b, intent) {
    intent = intent || {};
    if (intent.focus === "history") {
      if (a.isCurrent !== b.isCurrent) return a.isCurrent ? 1 : -1;
      var histRank = { SUPERSEDED: 0, EXPIRED: 1, ACTIVE: 2 };
      var ha = histRank[a.memoryStatus] != null ? histRank[a.memoryStatus] : 9;
      var hb = histRank[b.memoryStatus] != null ? histRank[b.memoryStatus] : 9;
      if (ha !== hb) return ha - hb;
      if (intent.oldestFocus && a._time !== b._time) return a._time - b._time;
    } else if (intent.latestFocus) {
      if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
      if (a._time !== b._time) return b._time - a._time;
    } else if (intent.kind === "TASK" && intent.expiredFocus) {
      var expRank = { EXPIRED: 0, ACTIVE: 1, SUPERSEDED: 2 };
      var ea = expRank[a.memoryStatus] != null ? expRank[a.memoryStatus] : 9;
      var eb = expRank[b.memoryStatus] != null ? expRank[b.memoryStatus] : 9;
      if (ea !== eb) return ea - eb;
    } else if (a.isCurrent !== b.isCurrent) {
      return a.isCurrent ? -1 : 1;
    }
    var rank = { ACTIVE: 0, EXPIRED: 1, SUPERSEDED: 2 };
    if (!(intent.kind === "TASK" && intent.expiredFocus) && intent.focus !== "history") {
      var ra = rank[a.memoryStatus] != null ? rank[a.memoryStatus] : 9;
      var rb = rank[b.memoryStatus] != null ? rank[b.memoryStatus] : 9;
      if (ra !== rb) return ra - rb;
    }
    if (b.score !== a.score) return b.score - a.score;
    if ((b._writeOrder || 0) !== (a._writeOrder || 0)) {
      return (b._writeOrder || 0) - (a._writeOrder || 0);
    }
    if (b._time !== a._time) return b._time - a._time;
    return String(a.memoryId).localeCompare(String(b.memoryId));
  }

  function toHit(memory, scored, intent, options) {
    var display = displayContent(memory);
    var evidenceValue =
      valueText(memory.objectValue) ||
      valueText(memory.due) ||
      locationDisplay(memory.location) ||
      valueText(memory.object) ||
      valueText(memory.subject) ||
      "";
    return {
      memoryId: memory.id,
      memoryType: typeOf(memory),
      content: display,
      score: scored.score,
      scoreKind: "rule",
      calibratedProbability: null,
      evidence: {
        memoryId: memory.id,
        matchedFields: scored.matchedFields.slice(),
        displayValue: evidenceValue,
        conflict: false,
        expired: scored.memoryStatus === "EXPIRED",
        superseded: scored.memoryStatus === "SUPERSEDED",
      },
      memoryStatus: scored.memoryStatus,
      timestamp: memory.timestamp || memory.createdAt || null,
      isCurrent: !!scored.isCurrent,
      matchedFields: scored.matchedFields.slice(),
      reason: "",
      _writeOrder: writeOrderOf(memory),
      _time: timeOf(memory),
      _predicate: memory.predicate,
      _subject: memory.subject,
    };
  }

  function retrieveMemories(query, memories, options) {
    var opts = options || {};
    var before = snapshotStore(memories);
    var intent = refineIntentWithStore(classifyRetrievalIntent(query), memories, opts);
    var list = Array.isArray(memories) ? memories : [];
    var hits = [];
    var i;
    var ambiguous = isAmbiguousEntitySet(intent, list, opts);

    if (isAmbiguousTaskQuery(intent, list)) {
      var afterTaskAmb = snapshotStore(memories);
      if (before !== afterTaskAmb) throw new Error("retrieveMemories must not mutate the memory store");
      return {
        query: String(query || ""),
        intent: intent,
        results: [],
        emptyReason: "ambiguous-entity",
        retrievalVersion: RETRIEVAL_VERSION,
      };
    }

    if (ambiguous && isLocationIntent(intent.raw) && !(intent.modifiers || []).length && !isBrandQuery(intent.raw)) {
      var afterAmb = snapshotStore(memories);
      if (before !== afterAmb) throw new Error("retrieveMemories must not mutate the memory store");
      return {
        query: String(query || ""),
        intent: intent,
        results: [],
        emptyReason: "ambiguous-entity",
        retrievalVersion: RETRIEVAL_VERSION,
      };
    }

    for (i = 0; i < list.length; i++) {
      var memory = list[i];
      if (!memory || isDeleted(memory)) continue;
      if (!allowStatus(memory, intent, opts)) continue;
      if (intent.kind === "TASK" && !intent.expiredFocus && isExpiredTask(memory, opts)) {
        continue;
      }
      var scored = scoreCandidate(memory, intent, opts);
      if (scored.skip) continue;
      var min = intent.kind === "UNKNOWN" ? MIN_UNKNOWN_SCORE : MIN_SCORE;
      if (scored.score < min) continue;
      hits.push(toHit(memory, scored, intent, opts));
    }

    detectConflicts(hits);
    hits.sort(function (a, b) {
      return sortHits(a, b, intent);
    });
    hits.forEach(function (hit, index) {
      hit.reason = reasonFor(hit, intent, index);
      delete hit._writeOrder;
      delete hit._time;
      delete hit._predicate;
      delete hit._subject;
    });

    if (intent.kind === "STATE" && intent.focus === "history") {
      hits = hits.filter(function (h) { return !h.isCurrent; }).concat(hits.filter(function (h) { return h.isCurrent; }));
    } else if (intent.kind === "STATE" && intent.focus === "current") {
      var currentHits = hits.filter(function (h) { return h.isCurrent; });
      var historyHits = hits.filter(function (h) { return !h.isCurrent; });
      hits = currentHits.concat(historyHits);
    }

    hits = hits.slice(0, MAX_RESULTS);

    var after = snapshotStore(memories);
    if (before !== after) {
      throw new Error("retrieveMemories must not mutate the memory store");
    }

    return {
      query: String(query || ""),
      intent: intent,
      results: hits,
      emptyReason: hits.length ? null : "no-confident-match",
      retrievalVersion: RETRIEVAL_VERSION,
    };
  }

  function formatAnswer(retrieval) {
    if (!retrieval || !retrieval.results || !retrieval.results.length) {
      var kind = retrieval && retrieval.intent && retrieval.intent.kind;
      if (kind === "PROFILE") return "我目前没有记住相关的长期偏好。";
      if (kind === "TASK") return "我目前没有匹配的有效待办。";
      if (kind === "STATE") return "我目前没有记住相关的当前状态。";
      if (kind === "EPISODIC") return "我目前没有匹配的历史事件记忆。";
      return "我目前没有匹配的相关记忆。";
    }
    var top = retrieval.results[0];
    var intent = retrieval.intent || {};
    if (top.memoryType === "PROFILE") {
      var pref = top.evidence.displayValue || top.content;
      return "根据已有偏好，你喜欢" + pref + "。";
    }
    if (top.memoryType === "TASK") {
      if (intent.listFocus || retrieval.results.length > 1) {
        var items = retrieval.results
          .filter(function (r) { return r.memoryStatus === "ACTIVE"; })
          .map(function (r) { return r.content; });
        if (!items.length) return "我目前没有匹配的有效待办。";
        return "你有待办：" + items.join("；") + "。";
      }
      return "你的待办是" + top.content + "。";
    }
    if (top.memoryType === "STATE") {
      var prefix = top.isCurrent ? "现在" : "以前";
      return "你的" + (top.content.indexOf("在") >= 0 ? top.content.replace("在", prefix + "在") : top.content) + "。";
    }
    return top.content ? "我记得：" + top.content + "。" : "我目前没有匹配的相关记忆。";
  }

  function buildExplain(retrieval) {
    if (!retrieval) return null;
    var top = retrieval.results && retrieval.results[0];
    if (!top) {
      return {
        kind: "retrieval",
        reason: retrieval.emptyReason === "no-confident-match" ? "没有达到匹配门槛的记忆，未放宽到任意匹配。" : "没有检索结果。",
      };
    }
    var historyIds = (retrieval.results || [])
      .filter(function (r) { return !r.isCurrent && r.memoryStatus === "SUPERSEDED"; })
      .map(function (r) { return r.memoryId; });
    return {
      kind: "retrieval",
      entity: top.evidence.displayValue || "",
      currentState: top.isCurrent ? top.evidence.displayValue : "",
      evidenceText: top.evidence.displayValue || "",
      memoryId: top.memoryId,
      matchedFields: top.matchedFields.slice(),
      reason: top.reason,
      historyMemoryIds: historyIds,
    };
  }

  function formatQueryResponse(retrieval) {
    return {
      answer: formatAnswer(retrieval),
      explain: buildExplain(retrieval),
      evidence: retrieval && retrieval.results && retrieval.results[0] ? retrieval.results[0] : null,
      isClarify: false,
    };
  }

  var api = {
    RETRIEVAL_VERSION: RETRIEVAL_VERSION,
    MIN_SCORE: MIN_SCORE,
    retrieveMemories: retrieveMemories,
    retrieveStructured: function(query,memories,options) {
      if(!root.MemoryHookQueryPlanner) throw new Error("structured-planner-unavailable");
      return root.MemoryHookQueryPlanner.plan(query,memories,options);
    },
    classifyRetrievalIntent: classifyRetrievalIntent,
    isV1LocationQuery: isV1LocationQuery,
    formatAnswer: formatAnswer,
    buildExplain: buildExplain,
    formatQueryResponse: formatQueryResponse,
    displayContent: displayContent,
  };

  root.MemoryHookRetrieval = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
