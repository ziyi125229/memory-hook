/**
 * Memory Hook V2 — Memory Write Policy
 *
 * decideMemoryWrite() never mutates storage.
 * executeMemoryDecision() / executeDelete() perform writes.
 *
 * Actions: WRITE | UPDATE | CLARIFY | IGNORE
 * Delete is a separate flow (not one of the four write actions).
 *
 * This is a rule layer on top of parseMemories / resolveStates. It is not an LLM
 * long-term memory system.
 */
(function (root) {
  "use strict";

  var Schema = root.MemoryHookSchema;
  var POLICY_VERSION = (Schema && Schema.POLICY_VERSION) || "2.1.0";
  var writeSeq = 0;
  var LOG_KEY = "memory-hook-v2-decisions";
  var MAX_LOGS = 200;
  var STATE_EVENTS = (Schema && Schema.STATE_EVENTS) || [
    "place",
    "move",
    "lend",
    "return",
    "possession_transfer",
  ];

  var decisionLogs = [];

  function schema() {
    return root.MemoryHookSchema || Schema;
  }

  function nowIso(now) {
    return schema() ? schema().nowIso(now) : new Date().toISOString();
  }

  function uid(prefix) {
    return schema() ? schema().uid(prefix) : prefix + "_" + Date.now().toString(36);
  }

  function clampConfidence(v, fb) {
    return schema() ? schema().clampConfidence(v, fb) : Math.max(0, Math.min(1, Number(v) || fb || 0));
  }

  function seedWriteSeq(memories) {
    (memories || []).forEach(function (m) {
      var w = Number(m && m.writeOrder);
      if (isFinite(w) && w > writeSeq) writeSeq = w;
    });
  }

  function nextWriteOrder() {
    writeSeq += 1;
    return writeSeq;
  }

  function clean(text) {
    return String(text || "")
      .replace(/[。！？!?]/g, "")
      .replace(/\s+/g, " ")
      .trim();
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
    return !!x && x === y;
  }

  function activeMemories(list) {
    return (list || []).filter(function (m) {
      if (!m) return false;
      if (m.memoryStatus === "DELETED" || m.deleted) return false;
      if (m.memoryStatus === "EXPIRED") return false;
      return m.memoryStatus !== "SUPERSEDED";
    });
  }

  function allNonDeleted(list) {
    return (list || []).filter(function (m) {
      return m && m.memoryStatus !== "DELETED" && !m.deleted;
    });
  }

  function scopeOf(text, tags) {
    var s = String(text || "");
    var found = [];
    var map = [
      [/开会|会议(?!纪要)/, "开会"],
      [/写周报|周报/, "写周报"],
      [/在家|家里/, "在家"],
      [/工作时|上班时|工作中/, "工作"],
      [/运动时|健身/, "运动"],
    ];
    for (var i = 0; i < map.length; i++) {
      if (map[i][0].test(s)) found.push("scope:" + map[i][1]);
    }
    (tags || []).forEach(function (t) {
      if (String(t).indexOf("scope:") === 0 && found.indexOf(t) < 0) found.push(t);
    });
    return found;
  }

  function canonicalValue(value) {
    return String(value || "")
      .toLowerCase()
      .replace(/喜欢喝|喜欢吃|喜欢用|喜欢|想吃|想喝/g, "")
      .replace(/[的了啊呢吧呀\s]/g, "")
      .trim();
  }

  function valuesSimilar(a, b) {
    var x = canonicalValue(a);
    var y = canonicalValue(b);
    if (!x || !y) return false;
    if (x === y) return true;
    if (x.length >= 2 && y.length >= 2 && (x.indexOf(y) >= 0 || y.indexOf(x) >= 0)) return true;
    return false;
  }

  function textOf(memory) {
    return [memory && memory.content, memory && memory.originalText, memory && memory.object, memory && memory.subject]
      .filter(Boolean)
      .join(" ");
  }

  function looksLikeQuery(text) {
    var s = String(text || "");
    return /[？?]/.test(s) || /在哪|在哪里|放哪|借给谁|什么了|哪些/.test(s);
  }

  function looksLikeTranslation(text) {
    var s = String(text || "");
    if (/翻译软件|翻译器/.test(s)) return false;
    return /帮我翻译|翻译成|翻成(?:英文|中文|日文|韩文)|translate\s/i.test(s) || /^翻译[：:]/.test(s);
  }

  function looksLikeOneOff(text) {
    return /这次|这一次|这趟|这顿|这一趟|今日这|今天这顿/.test(String(text || ""));
  }

  function looksLikeVagueDeixis(text) {
    var s = clean(text);
    return /把那个改|把这个改|把那个换|把这个换/.test(s) || /^(?:请)?(?:帮我)?(?:把)?(?:那个|这个|它)(?:给)?(?:改|换)一下/.test(s);
  }

  function looksLikeVagueCorrection(text) {
    var s = String(text || "")
      .replace(/[。！？!?，,、\s]/g, "")
      .trim();
    return /^(?:不对|不是|说错了)?(?:我)?(?:改一下|纠正一下|更正一下)(?:吧|啊|了)?$/.test(s);
  }

  function looksLikeDelete(text) {
    var s = clean(text);
    return /(?:删除|删掉|忘掉|忘记|不要再记住|别再记住|从记忆里去掉)/.test(s);
  }

  function looksLikeRetract(text) {
    return /刚才说错|说错了|不是.{1,12}是|我改口/.test(clean(text));
  }

  function extractDeleteQuery(text) {
    var s = clean(text);
    var m =
      s.match(/(?:删除|删掉|忘掉|忘记|不要再记住|别再记住)(?:关于)?(.+?)(?:的记忆|这条记忆|这条)?$/) ||
      s.match(/把(.+?)(?:的记忆)?(?:删除|删掉|忘掉)/);
    if (!m) return "";
    return m[1]
      .replace(/关于/g, "")
      .replace(/的记忆/g, "")
      .replace(/这条/g, "")
      .replace(/^我喜欢/, "")
      .trim();
  }

  function isStateParsed(m) {
    return !!(
      m &&
      m.object &&
      !m.uncertain &&
      STATE_EVENTS.indexOf(m.event) >= 0 &&
      (m.confidence == null || m.confidence >= 0.75)
    );
  }

  function isPlausibleStateParse(m, text) {
    if (!isStateParsed(m)) return false;
    var obj = String(m.object || "");
    if (/喜欢|习惯|翻译|拿铁|美式|偏好/.test(obj)) return false;
    if (/^我现/.test(obj) || obj === "我" || obj.length > 16) return false;
    var locRaw = m.location && (m.location.raw || (m.location.hierarchy && m.location.hierarchy.join("")));
    if (
      (/喜欢|习惯|翻译成|改成|不喝|不想/.test(String(text || "")) || looksLikeStablePreference(text) || looksLikeCorrection(text)) &&
      !(locRaw && /客厅|卧室|玄关|厨房|书房|茶几|书桌|柜子|抽屉|沙发|床/.test(String(locRaw))) &&
      !m.person
    ) {
      return false;
    }
    return true;
  }

  function predicateFromEvent(event) {
    if (event === "lend") return "borrower";
    if (event === "possession_transfer") return "holder";
    if (event === "place" || event === "move" || event === "return") return "location";
    return "state";
  }

  function weekdayToken(text) {
    var s = String(text || "");
    var m = s.match(/周[一二三四五六日天]|星期[一二三四五六日天]|周一|周二|周三|周四|周五|周六|周日/);
    return m ? m[0] : "";
  }

  function extractTaskTitle(text) {
    var s = clean(text)
      .replace(/提醒我/, "")
      .replace(/记得/, "")
      .replace(/改到.+/, "")
      .replace(/推迟到.+/, "")
      .replace(/截止.+/, "")
      .replace(/周[一二三四五六日天]|星期[一二三四五六日天]/g, "")
      .replace(/要|得|去/g, "")
      .trim();
    s = s.replace(/开/g, "");
    return s || "任务";
  }

  function looksLikeTask(text) {
    var s = String(text || "");
    return /提醒我|待办|deadline|截止|改到周|改到星期|下周.|周会|记得.*之前/.test(s);
  }

  function looksLikeExplicitRemember(text) {
    return /记住(?:一下|这个|我)?/.test(String(text || ""));
  }

  function looksLikeStablePreference(text) {
    var s = String(text || "");
    if (looksLikeOneOff(s)) return false;
    return /以后都|平时都|一般都|我喜欢|我现在喜欢|现在喜欢|我习惯|我更喜欢|不要给我|默认/.test(s);
  }

  function looksLikeCorrection(text) {
    var s = String(text || "");
    return (
      /现在喜欢|不(喝|吃|用|想)?.{0,6}了|改成|改到|纠正|更正|不是.{1,12}是|以后改/.test(s) ||
      looksLikeRetract(s)
    );
  }

  function extractPreferenceValue(text) {
    var s = clean(text);
    var m =
      s.match(/现在喜欢(?:喝|吃|用)?(.+?)(?:，|,|不|$)/) ||
      s.match(/改成(?:喝|吃|用)?(.+?)(?:，|,|$)/) ||
      s.match(/不是.+?是(?:喝|吃|用)?(.+)$/) ||
      s.match(/以后都(?:喝|吃|用)?(.+)$/) ||
      s.match(/我(?:以后|平时|一般)?(?:都)?喜欢(?:喝|吃|用)?(.+)$/) ||
      s.match(/我习惯(.+)$/);
    if (!m) return "";
    return m[1].replace(/不.+$/, "").replace(/了$/, "").trim();
  }

  function extractRememberedFact(text) {
    var s = clean(text);
    var proj = s.match(/记住(?:一下)?(?:这个)?项目(?:的?(?:名字|名称))?叫(.+)/) || s.match(/记住这个项目叫(.+)/);
    if (proj) {
      return { subject: "项目", predicate: "named", object: proj[1].trim(), memoryType: "PROFILE" };
    }
    var named = s.match(/记住(?:一下)?(.+?)叫(.+)/);
    if (named) {
      return { subject: named[1].trim(), predicate: "named", object: named[2].trim(), memoryType: "PROFILE" };
    }
    var fact = s.match(/记住(?:一下)?(.+)/);
    if (fact) {
      return { subject: "user", predicate: "remembers", object: fact[1].trim(), memoryType: "PROFILE" };
    }
    return null;
  }

  function makeCandidate(partial) {
    return Object.assign(
      {
        memoryType: "EPISODIC",
        subject: "user",
        predicate: "notes",
        object: null,
        content: "",
        confidence: 0.8,
        tags: [],
        sourceKind: "USER_EXPLICIT",
        parsed: null,
      },
      partial
    );
  }

  /**
   * Split one utterance into typed candidates. Same input may yield several.
   * One-off behavior is never promoted to PROFILE.
   */
  function classifyCandidates(text, parsedList, options) {
    var candidates = [];
    var parsed = parsedList || [];
    var scopes = scopeOf(text);
    var i;

    for (i = 0; i < parsed.length; i++) {
      var m = parsed[i];
      if (isPlausibleStateParse(m, text)) {
        candidates.push(
          makeCandidate({
            memoryType: "STATE",
            subject: m.object,
            predicate: predicateFromEvent(m.event),
            object: m.location || m.person || null,
            content: m.originalText || text,
            confidence: clampConfidence(m.confidence, 0.92),
            tags: scopes.slice(),
            parsed: m,
            sourceKind: "USER_EXPLICIT",
          })
        );
      }
    }

    if (looksLikeTranslation(text) || looksLikeQuery(text)) {
      return candidates;
    }

    if (looksLikeTask(text) && !candidates.some(function (c) { return c.memoryType === "STATE"; })) {
      var due = weekdayToken(text);
      var title = extractTaskTitle(text);
      candidates.push(
        makeCandidate({
          memoryType: "TASK",
          subject: title,
          predicate: due ? "scheduled_on" : "task",
          object: due || title,
          taskKey: canonicalValue(title),
          due: due,
          content: text,
          confidence: 0.86,
          tags: scopes.concat(due ? ["due:" + due] : []),
          validUntil: null,
          sourceKind: "USER_EXPLICIT",
        })
      );
    }

    if (looksLikeOneOff(text) && looksLikeStablePreference(text.replace(/这次|这一次|这趟|这顿/, ""))) {
      // Keep as a possible EPISODIC note only if it is a past event, else no PROFILE.
      if (/了$|去了|吃了/.test(clean(text))) {
        candidates.push(
          makeCandidate({
            memoryType: "EPISODIC",
            subject: "user",
            predicate: "happened",
            object: extractPreferenceValue(text) || clean(text),
            content: text,
            confidence: 0.7,
            tags: scopes.concat(["one-off"]),
            sourceKind: "USER_INFERRED",
          })
        );
      }
      return candidates;
    }

    var remembered = looksLikeExplicitRemember(text) ? extractRememberedFact(text) : null;
    if (remembered && !candidates.some(function (c) { return c.memoryType === "STATE"; })) {
      candidates.push(
        makeCandidate({
          memoryType: remembered.memoryType,
          subject: remembered.subject,
          predicate: remembered.predicate,
          object: remembered.object,
          content: text,
          confidence: 0.9,
          tags: scopes.slice(),
          sourceKind: "USER_EXPLICIT",
        })
      );
    }

    if (looksLikeStablePreference(text) && !remembered) {
      var prefVal = extractPreferenceValue(text);
      var style = clean(text).match(/(?:喜欢|偏好)(.+)$/);
      var value = prefVal || (style ? style[1] : "");
      if (value) {
        candidates.push(
          makeCandidate({
            memoryType: "PROFILE",
            subject: scopes.length ? scopes[0].replace("scope:", "") : "user",
            predicate: scopes.length ? "prefers_in_scope" : "prefers",
            object: value,
            content: text,
            confidence: 0.88,
            tags: scopes.slice(),
            sourceKind: "USER_EXPLICIT",
          })
        );
      }
    }

    if (!candidates.length && looksLikeCorrection(text)) {
      var corrected = extractPreferenceValue(text);
      if (corrected) {
        candidates.push(
          makeCandidate({
            memoryType: "PROFILE",
            subject: "user",
            predicate: "prefers",
            object: corrected,
            content: text,
            confidence: 0.84,
            tags: scopes.slice(),
            sourceKind: "USER_EXPLICIT",
          })
        );
      }
    }

    return candidates;
  }

  function findStateTargets(candidate, existing, options) {
    return allNonDeleted(existing).filter(function (m) {
      var type = m.memoryType || (STATE_EVENTS.indexOf(m.event) >= 0 ? "STATE" : "");
      if (type !== "STATE" && STATE_EVENTS.indexOf(m.event) < 0) return false;
      return sameEntity(m.object, candidate.subject, options);
    });
  }

  function findProfileTargets(candidate, existing) {
    return activeMemories(existing).filter(function (m) {
      if ((m.memoryType || "") !== "PROFILE") return false;
      var samePred = !candidate.predicate || m.predicate === candidate.predicate || m.predicate === "prefers" || candidate.predicate === "prefers";
      var sameScope = scopeKey(m) === scopeKey(candidate);
      if (!samePred) return false;
      if (candidate.predicate === "named") {
        return m.predicate === "named" && canonicalValue(m.subject) === canonicalValue(candidate.subject);
      }
      if (!sameScope) return false;
      return (
        valuesSimilar(m.object, candidate.object) ||
        valuesSimilar(m.objectValue, candidate.object) ||
        valuesSimilar(m.content, candidate.content)
      );
    });
  }

  function findSameScopeProfiles(candidate, existing) {
    return activeMemories(existing).filter(function (m) {
      if ((m.memoryType || "") !== "PROFILE") return false;
      if (scopeKey(m) !== scopeKey(candidate)) return false;
      if (candidate.predicate === "named") return m.predicate === "named" && canonicalValue(m.subject) === canonicalValue(candidate.subject);
      return m.predicate === candidate.predicate || m.predicate === "prefers" || candidate.predicate === "prefers";
    });
  }

  function scopeKey(x) {
    var tags = (x && x.tags) || [];
    var scopes = tags.filter(function (t) { return String(t).indexOf("scope:") === 0; }).sort();
    return scopes.join("|") || "";
  }

  function taskIdentity(x) {
    if (!x) return "";
    if (x.taskKey) return canonicalValue(x.taskKey);
    var title = x.memoryType === "TASK" || x.type === "task" ? x.subject : "";
    if (/^user$/.test(String(title || ""))) title = "";
    if (!title && x.subject && !weekdayToken(x.subject)) title = x.subject;
    return canonicalValue(title);
  }

  function dueOf(x) {
    if (!x) return "";
    if (x.due) return canonicalValue(x.due);
    var fromTag = ((x.tags || []).filter(function (t) { return String(t).indexOf("due:") === 0; })[0] || "").slice(4);
    if (fromTag) return canonicalValue(fromTag);
    if (typeof x.objectValue === "string" && weekdayToken(x.objectValue)) return canonicalValue(weekdayToken(x.objectValue));
    if (typeof x.object === "string" && weekdayToken(x.object) && taskIdentity(x) !== canonicalValue(x.object)) {
      return canonicalValue(weekdayToken(x.object));
    }
    return canonicalValue(weekdayToken(x.content || x.originalText || ""));
  }

  function sameTaskIdentity(a, b) {
    var ia = taskIdentity(a);
    var ib = taskIdentity(b);
    return !!ia && ia === ib && scopeKey(a) === scopeKey(b);
  }

  function findTaskTargets(candidate, existing) {
    return activeMemories(existing).concat(
      (existing || []).filter(function (m) { return m && m.memoryType === "TASK" && m.memoryStatus === "EXPIRED"; })
    ).filter(function (m) {
      if (!m || (m.memoryType || "") !== "TASK") return false;
      if (m.memoryStatus === "DELETED") return false;
      return sameTaskIdentity(m, candidate);
    });
  }

  function isDuplicateCandidate(candidate, existing, options) {
    if (candidate.memoryType === "STATE") {
      var states = findStateTargets(candidate, existing, options).filter(function (m) {
        return m.isCurrent !== false && m.memoryStatus !== "SUPERSEDED";
      });
      return states.some(function (m) {
        var sameLoc =
          candidate.parsed &&
          candidate.parsed.location &&
          m.location &&
          String((m.location && m.location.raw) || "") === String((candidate.parsed.location && candidate.parsed.location.raw) || "");
        var samePerson = (m.person || "") === ((candidate.parsed && candidate.parsed.person) || "");
        var sameEvent = (m.event || "") === ((candidate.parsed && candidate.parsed.event) || "");
        var sameStatus = (m.status || "") === ((candidate.parsed && candidate.parsed.status) || "");
        return (sameLoc || (!m.location && !candidate.parsed.location)) && samePerson && sameEvent && sameStatus;
      });
    }
    if (candidate.memoryType === "PROFILE") {
      return findProfileTargets(candidate, existing).some(function (m) {
        return valuesSimilar(m.object, candidate.object) || valuesSimilar(m.objectValue, candidate.object);
      });
    }
    if (candidate.memoryType === "TASK") {
      return findTaskTargets(candidate, existing).some(function (m) {
        return dueOf(m) === dueOf(candidate);
      });
    }
    return false;
  }

  function makeDecision(partial, input) {
    return Object.assign(
      {
        id: uid("d"),
        action: "IGNORE",
        candidateMemoryId: undefined,
        targetMemoryId: undefined,
        memoryType: undefined,
        ruleId: "unknown",
        reason: "",
        policyVersion: POLICY_VERSION,
        createdAt: nowIso(),
        userMessage: "",
        clarifyQuestion: "",
        flow: "write-policy",
      },
      partial
    );
  }

  function recordLog(decision, extra) {
    var row = {
      id: decision.id,
      action: decision.action,
      flow: decision.flow || "write-policy",
      memoryType: decision.memoryType || null,
      targetMemoryId: decision.targetMemoryId || null,
      candidateMemoryId: decision.candidateMemoryId || null,
      ruleId: decision.ruleId,
      reason: decision.reason,
      policyVersion: decision.policyVersion,
      createdAt: decision.createdAt,
    };
    if (extra) {
      Object.keys(extra).forEach(function (k) {
        if (k === "inputPreview" || k === "inputDigest") return;
        row[k] = extra[k];
      });
    }
    decisionLogs.unshift(row);
    if (decisionLogs.length > MAX_LOGS) decisionLogs.length = MAX_LOGS;
    return row;
  }

  function attachLogMemoryId(decisionId, memoryId, field) {
    var key = field || "candidateMemoryId";
    for (var i = 0; i < decisionLogs.length; i++) {
      if (decisionLogs[i].id === decisionId) {
        decisionLogs[i][key] = memoryId;
        break;
      }
    }
  }

  function matchDeleteTargets(query, existing, options) {
    var q = canonicalValue(query);
    if (!q) return [];
    return allNonDeleted(existing).filter(function (m) {
      var blob = canonicalValue([m.object, m.subject, m.content, m.originalText, m.person].filter(Boolean).join(""));
      if (!blob) return false;
      if (blob.indexOf(q) >= 0 || q.indexOf(blob) >= 0) return true;
      return sameEntity(m.object, query, options) || sameEntity(m.subject, query, options);
    });
  }

  function decideDelete(input, existing, options) {
    var query = extractDeleteQuery(input);
    var targets = matchDeleteTargets(query, existing, options);
    if (!query) {
      var active = activeMemories(existing);
      if (active.length === 1) {
        return {
          flow: "delete",
          decision: makeDecision(
            {
              action: "DELETE",
              flow: "delete",
              targetMemoryId: active[0].id,
              ruleId: "delete-unique-implicit",
              reason: "删除请求未写明对象，但当前只有一条可删除记忆，按该条执行。",
              userMessage: "已删除这条记忆。",
            },
            input
          ),
          targets: [active[0]],
        };
      }
      return {
        flow: "delete",
        decision: makeDecision(
          {
            action: "CLARIFY",
            flow: "delete",
            ruleId: "delete-ambiguous",
            reason: "删除请求没有指出对象，且存在多条记忆，不能猜删。",
            clarifyQuestion: "你想删除哪一条记忆？请说出物品、偏好或任务名称。",
            userMessage: "需要你确认要删除哪一条。",
          },
          input
        ),
        targets: [],
      };
    }
    if (targets.length === 0) {
      return {
        flow: "delete",
        decision: makeDecision(
          {
            action: "CLARIFY",
            flow: "delete",
            ruleId: "delete-not-found",
            reason: "删除请求没有匹配到已有记忆。",
            clarifyQuestion: "我没有找到关于「" + query + "」的记忆。你指的是哪一条？",
            userMessage: "没有找到要删除的记忆。",
          },
          input
        ),
        targets: [],
      };
    }
    if (targets.length > 1) {
      var names = [];
      targets.forEach(function (t) {
        var n = t.object || t.subject || t.id;
        if (names.indexOf(n) < 0) names.push(n);
      });
      if (names.length > 1) {
        return {
          flow: "delete",
          decision: makeDecision(
            {
              action: "CLARIFY",
              flow: "delete",
              ruleId: "delete-ambiguous",
              reason: "删除请求匹配到多条记忆，不能随机删除。",
              clarifyQuestion: "你想删除的是 " + names.join("，") + " 中的哪一条？",
              userMessage: "匹配到多条记忆，需要确认。",
            },
            input
          ),
          targets: targets,
        };
      }
    }
    return {
      flow: "delete",
      decision: makeDecision(
        {
          action: "DELETE",
          flow: "delete",
          targetMemoryId: targets[0].id,
          memoryType: targets[0].memoryType,
          ruleId: "delete-explicit",
          reason: "用户明确要求删除匹配到的目标记忆。",
          userMessage: "已删除相关记忆。",
        },
        input
      ),
        targets: targets,
    };
  }

  function currentStateId(candidate, existing, options) {
    var hits = findStateTargets(candidate, existing, options).filter(function (m) {
      return m.isCurrent || m.memoryStatus === "ACTIVE";
    });
    var current = hits.filter(function (m) { return m.isCurrent; });
    if (current.length === 1) return current[0];
    if (hits.length === 1) return hits[0];
    return null;
  }

  /**
   * Decision pipeline (no storage writes):
   * 1. invalid input
   * 2. delete flow
   * 3. high-impact deixis / unclear correction → CLARIFY
   * 4. classify candidates
   * 5. match existing (duplicate / conflict / scope)
   * 6. WRITE / UPDATE / IGNORE
   */
  function decideMemoryWrite(input, existingMemories, options) {
    var opts = options || {};
    var text = String(input || "");
    var existing = existingMemories || [];
    var parsed = opts.parsed || [];

    if (!text.trim()) {
      var invalid = makeDecision(
        {
          action: "IGNORE",
          ruleId: "invalid-input",
          reason: "输入为空或无效，不写入记忆。",
          userMessage: "先说一句要记住的话。",
        },
        text
      );
      return { flow: "write-policy", decisions: [invalid], candidates: [] };
    }

    if (looksLikeDelete(text)) {
      var del = decideDelete(text, existing, opts);
      return { flow: "delete", decisions: [del.decision], candidates: [], targets: del.targets };
    }

    if (looksLikeVagueDeixis(text)) {
      var deixis = makeDecision(
        {
          action: "CLARIFY",
          ruleId: "vague-deixis-clarify",
          reason: "指代词「那个/这个」无法唯一对应已有记忆，高影响歧义，暂缓写入。",
          clarifyQuestion: "你说的「那个」是指哪一条记忆？请说出名称。",
          userMessage: "我还不确定你要改哪一条。",
        },
        text
      );
      return { flow: "write-policy", decisions: [deixis], candidates: [] };
    }

    if (looksLikeVagueCorrection(text)) {
      var actives = activeMemories(existing);
      if (actives.length !== 1) {
        var unclear = makeDecision(
          {
            action: "CLARIFY",
            ruleId: "correction-ambiguous",
            reason: "用户要纠正已有信息，但没有给出对象，且无法唯一确定目标记忆。",
            clarifyQuestion: "你想改的是哪一条？请说出物品、偏好或任务名称。",
            userMessage: "需要你确认要改哪一条。",
          },
          text
        );
        return { flow: "write-policy", decisions: [unclear], candidates: [] };
      }
    }

    if (looksLikeTranslation(text)) {
      var tr = makeDecision(
        {
          action: "IGNORE",
          ruleId: "ignore-translate",
          reason: "这是临时翻译请求，没有长期复用价值，不写入长期记忆。对话中仍可使用该文本。",
          userMessage: "这次先不写入长期记忆。",
        },
        text
      );
      return { flow: "write-policy", decisions: [tr], candidates: [] };
    }

    if (looksLikeQuery(text) && !looksLikeExplicitRemember(text) && !looksLikeCorrection(text)) {
      var q = makeDecision(
        {
          action: "IGNORE",
          ruleId: "ignore-query",
          reason: "这是查询而不是写入。",
          userMessage: "",
        },
        text
      );
      return { flow: "write-policy", decisions: [q], candidates: [] };
    }

    var candidates = classifyCandidates(text, parsed, opts);

    if (looksLikeOneOff(text) && !candidates.some(function (c) { return c.memoryType === "STATE" || c.memoryType === "TASK"; })) {
      var oneoff = makeDecision(
        {
          action: "IGNORE",
          memoryType: "PROFILE",
          ruleId: "profile-oneoff-ignore",
          reason: "一次性选择不足以支持长期画像。不写入 PROFILE；如需记住这次行程请明确说「记住」。",
          userMessage: "这次的选择我先不当作长期偏好。",
        },
        text
      );
      return { flow: "write-policy", decisions: [oneoff], candidates: candidates };
    }

    if (!candidates.length) {
      if (looksLikeCorrection(text) || looksLikeVagueCorrection(text)) {
        var noTarget = makeDecision(
          {
            action: "CLARIFY",
            ruleId: "correction-ambiguous",
            reason: "识别到纠正意图，但无法确定要更新的目标记忆。",
            clarifyQuestion: "你想纠正哪一条记忆？",
            userMessage: "我还不确定要改哪一条。",
          },
          text
        );
        return { flow: "write-policy", decisions: [noTarget], candidates: [] };
      }
      var parsedUncertain = parsed.some(function (m) {
        return m && (m.uncertain || !m.object);
      });
      if (parsedUncertain || /它|那个东西|这个东西/.test(text)) {
        var ask = /它/.test(text) && !/其它|其他/.test(text)
          ? "我可以帮你记，但你说的「它」是指哪件东西？"
          : "我还不确定你指的是哪件东西。告诉我物品名称，我就能帮你记住。";
        var vague = makeDecision(
          {
            action: "CLARIFY",
            ruleId: "uncertain-parse-clarify",
            reason: "解析结果不确定，不能把高影响歧义写成当前状态。",
            clarifyQuestion: ask,
            userMessage: ask,
          },
          text
        );
        return { flow: "write-policy", decisions: [vague], candidates: [] };
      }
      var ignoreUnknown = makeDecision(
        {
          action: "IGNORE",
          ruleId: "ignore-ephemeral",
          reason: "没有识别到可复用的长期记忆，也没有可靠的物品状态。不猜测写入。",
          userMessage: "这次先不写入长期记忆。",
        },
        text
      );
      return { flow: "write-policy", decisions: [ignoreUnknown], candidates: [] };
    }

    var decisions = [];
    for (var i = 0; i < candidates.length; i++) {
      decisions.push(decideOne(candidates[i], text, existing, opts));
    }
    return { flow: "write-policy", decisions: decisions, candidates: candidates };
  }

  function decideOne(candidate, text, existing, options) {
    if (candidate.memoryType === "STATE") {
      if (isDuplicateCandidate(candidate, existing, options)) {
        return makeDecision(
          {
            action: "IGNORE",
            memoryType: "STATE",
            targetMemoryId: (currentStateId(candidate, existing, options) || {}).id,
            ruleId: "state-duplicate",
            reason: "已有相同的物品状态，避免无意义重复写入。",
            userMessage: "这条已经记住了。",
          },
          text
        );
      }
      var attributed = findAmbiguousStateEntities(candidate, existing, options);
      if (attributed) return attributed;

      var prev = currentStateId(candidate, existing, options);
      if (prev) {
        return makeDecision(
          {
            action: "UPDATE",
            memoryType: "STATE",
            targetMemoryId: prev.id,
            candidateMemoryId: candidate.parsed && candidate.parsed.id,
            ruleId: "state-update",
            reason: "同一实体的当前状态发生变化，写入新状态并保留历史（交由 resolveStates）。",
            userMessage: "已更新" + (candidate.subject || "物品") + "的状态。",
          },
          text
        );
      }
      return makeDecision(
        {
          action: "WRITE",
          memoryType: "STATE",
          candidateMemoryId: candidate.parsed && candidate.parsed.id,
          ruleId: "state-write",
          reason: "识别到明确的物品状态，且没有可更新的已有记忆，创建新状态记忆。",
          userMessage: "好的，我记住了。",
        },
        text
      );
    }

    if (candidate.memoryType === "PROFILE") {
      var sameValue = findProfileTargets(candidate, existing);
      if (sameValue.length === 1 && valuesSimilar(sameValue[0].object, candidate.object)) {
        return makeDecision(
          {
            action: "IGNORE",
            memoryType: "PROFILE",
            targetMemoryId: sameValue[0].id,
            ruleId: "profile-duplicate",
            reason: "已存在同样的长期偏好，避免无意义重复写入。",
            userMessage: "这条偏好已经记住了。",
          },
          text
        );
      }
      var scoped = findSameScopeProfiles(candidate, existing);
      if (looksLikeCorrection(text) || (scoped.length === 1 && !valuesSimilar(scoped[0].object, candidate.object))) {
        if (scoped.length === 1) {
          return makeDecision(
            {
              action: "UPDATE",
              memoryType: "PROFILE",
              targetMemoryId: scoped[0].id,
              ruleId: "profile-update",
              reason: "用户明确修正同一适用范围下的已有偏好。",
              userMessage: "已更新你的偏好。",
            },
            text
          );
        }
        if (scoped.length > 1) {
          return makeDecision(
            {
              action: "CLARIFY",
              memoryType: "PROFILE",
              ruleId: "correction-ambiguous",
              reason: "纠正偏好时匹配到多条相似记忆，不能随机更新。",
              clarifyQuestion: "你想改的是哪一条偏好？",
              userMessage: "匹配到多条偏好，需要确认。",
            },
            text
          );
        }
      }
      return makeDecision(
        {
          action: "WRITE",
          memoryType: "PROFILE",
          ruleId: candidate.predicate === "named" ? "remember-explicit-write" : "profile-write",
          reason:
            candidate.predicate === "named"
              ? "用户明确要求记住一个稳定事实。"
              : "用户明确表达稳定偏好，且与已有偏好适用范围不冲突。",
          userMessage: "好的，我记住了。",
        },
        text
      );
    }

    if (candidate.memoryType === "TASK") {
      var tasks = findTaskTargets(candidate, existing);
      var uniqueTasks = uniqueById(tasks);
      if (uniqueTasks.length > 1) {
        return makeDecision(
          {
            action: "CLARIFY",
            memoryType: "TASK",
            ruleId: "correction-ambiguous",
            reason: "匹配到多条同名任务，不能随机更新。",
            clarifyQuestion: "你想改的是哪一个任务？",
            userMessage: "匹配到多个任务，需要确认。",
          },
          text
        );
      }
      if (uniqueTasks.length === 1) {
        if (dueOf(uniqueTasks[0]) === dueOf(candidate) && dueOf(candidate)) {
          return makeDecision(
            {
              action: "IGNORE",
              memoryType: "TASK",
              targetMemoryId: uniqueTasks[0].id,
              ruleId: "task-duplicate",
              reason: "已有相同任务与日期，避免重复写入。",
              userMessage: "这个任务已经记住了。",
            },
            text
          );
        }
        return makeDecision(
          {
            action: "UPDATE",
            memoryType: "TASK",
            targetMemoryId: uniqueTasks[0].id,
            ruleId: "task-update",
            reason: "同一任务的时间或进度发生变化，更新该任务而不是新建。",
            userMessage: "已更新任务时间。",
          },
          text
        );
      }
      return makeDecision(
        {
          action: "WRITE",
          memoryType: "TASK",
          ruleId: "task-write",
          reason: "识别到有复用价值的任务进度，创建任务记忆。",
          userMessage: "好的，我记住了这个任务。",
        },
        text
      );
    }

    return makeDecision(
      {
        action: "WRITE",
        memoryType: candidate.memoryType || "EPISODIC",
        ruleId: "episodic-write",
        reason: "识别到需要保留的历史事件。",
        userMessage: "好的，我记住了。",
      },
      text
    );
  }

  function uniqueById(list) {
    var seen = {};
    var out = [];
    (list || []).forEach(function (m) {
      if (!m || !m.id || seen[m.id]) return;
      seen[m.id] = true;
      out.push(m);
    });
    return out;
  }

  function findAmbiguousStateEntities(candidate, existing, options) {
    var h = helpersOf(options);
    if (typeof h.parseEntity !== "function") return null;
    var q = h.parseEntity(candidate.subject);
    if (!q || (q.attributes && q.attributes.length)) return null;
    var actives = allNonDeleted(existing).filter(function (m) {
      return m.isCurrent && m.object && STATE_EVENTS.indexOf(m.event) >= 0;
    });
    var attributed = actives.filter(function (m) {
      var e = h.parseEntity(m.object);
      return !!(
        e &&
        e.baseObject &&
        q.baseObject &&
        String(e.baseObject) === String(q.baseObject) &&
        e.attributes &&
        e.attributes.length
      );
    });
    // High-impact: bare name would overwrite one of several attributed entities.
    var bare = actives.filter(function (m) {
      var e = h.parseEntity(m.object);
      return e && e.attributes.length === 0 && String(e.baseObject) === String(q.baseObject);
    });
    if (!bare.length && attributed.length > 1) {
      return makeDecision(
        {
          action: "CLARIFY",
          memoryType: "STATE",
          ruleId: "state-ambiguous",
          reason: "存在多个带属性的同类物品，直接改状态可能写错对象。",
          clarifyQuestion: "你指的是 " + attributed.map(function (m) { return m.object; }).join(" 还是 ") + "？",
          userMessage: "有多件相似物品，需要确认。",
        },
        candidate.content
      );
    }
    return null;
  }

  function buildMemoryFromCandidate(candidate, decision, now, memories) {
    var parsed = candidate.parsed;
    var S = schema();
    var base;
    if (parsed) {
      base = Object.assign({}, parsed);
    } else {
      base = {
        type:
          candidate.memoryType === "PROFILE"
            ? "profile"
            : candidate.memoryType === "TASK"
            ? "task"
            : candidate.memoryType === "STATE"
            ? "location"
            : "episode",
        object:
          candidate.memoryType === "TASK"
            ? String(candidate.subject || candidate.object || "")
            : candidate.memoryType === "PROFILE"
            ? String(candidate.object || candidate.subject || "")
            : candidate.subject,
        location: null,
        person: null,
        event: candidate.memoryType === "STATE" ? "place" : null,
        status: candidate.memoryType === "STATE" ? "stored" : null,
        originalText: candidate.content,
        uncertain: false,
        confidence: candidate.confidence,
        source: "rule",
        isCurrent: candidate.memoryType === "STATE",
      };
    }
    base.memoryType = candidate.memoryType;
    base.memoryStatus = "ACTIVE";
    base.subject = candidate.subject;
    base.predicate = candidate.predicate;
    base.objectValue = candidate.object;
    if (candidate.memoryType === "TASK") {
      base.taskKey = candidate.taskKey || canonicalValue(candidate.subject);
      base.due = candidate.due || dueOf(candidate);
    }
    base.content = candidate.content;
    base.tags = (candidate.tags || []).slice();
    base.memorySource = { kind: candidate.sourceKind || "USER_EXPLICIT" };
    base.createdAt = now;
    base.updatedAt = now;
    base.timestamp = base.timestamp || now;
    base.writeOrder = nextWriteOrder();
    base.writtenByPolicy = POLICY_VERSION;
    if(candidate.parserSource === "llm") base.source = "ai";
    if (decision && decision.targetMemoryId) base.supersedesId = decision.targetMemoryId;
    if (candidate.validFrom) base.validFrom = candidate.validFrom;
    if (candidate.validUntil) base.validUntil = candidate.validUntil;
    return S ? S.normalizeMemory(base, now) : base;
  }

  function executeDelete(decision, memories, options) {
    var opts = options || {};
    var now = nowIso(opts.now);
    var S = schema();
    var ids = (opts.targets || [])
      .map(function (t) { return t && t.id; })
      .filter(Boolean);
    if (decision.targetMemoryId && ids.indexOf(decision.targetMemoryId) < 0) {
      ids.push(decision.targetMemoryId);
    }
    var deleted = [];
    for (var i = 0; i < memories.length; i++) {
      if (ids.indexOf(memories[i].id) < 0) continue;
      memories[i] = S
        ? S.markDeleted(memories[i], now)
        : {
            id: memories[i].id,
            memoryStatus: "DELETED",
            deleted: true,
            deletedAt: now,
            updatedAt: now,
            createdAt: memories[i].createdAt || now,
            isCurrent: false,
            content: "",
            originalText: "",
            subject: "",
            predicate: "",
            object: "",
            objectValue: null,
            tags: [],
            location: null,
            person: null,
            event: null,
            status: null,
            type: "general",
          };
      deleted.push(memories[i].id);
    }
    redactLogs(deleted);
    recordLog(decision);
    return { action: "DELETE", memory: null, deletedIds: deleted };
  }

  function redactLogs(memoryIds) {
    var set = {};
    (memoryIds || []).forEach(function (id) { if (id) set[id] = true; });
    decisionLogs.forEach(function (log) {
      if (set[log.targetMemoryId] || set[log.candidateMemoryId]) {
        log.reason = "相关记忆已删除。";
        log.redacted = true;
        delete log.inputPreview;
        delete log.inputDigest;
        delete log.clarifyQuestion;
      }
    });
  }

  function executeMemoryDecision(decision, candidate, memories, options) {
    var opts = options || {};
    var now = nowIso(opts.now);
    var S = schema();

    if (!decision) {
      return { action: "IGNORE", memory: null };
    }
    if (decision.action === "DELETE") {
      return executeDelete(decision, memories, opts);
    }
    recordLog(decision);

    if (decision.action === "CLARIFY" || decision.action === "IGNORE") {
      return { action: decision.action, memory: null };
    }
    if (decision.action === "WRITE") {
      seedWriteSeq(memories);
      var created = buildMemoryFromCandidate(candidate, decision, now, memories);
      if (!created.id) created.id = uid("m");
      memories.unshift(created);
      attachLogMemoryId(decision.id, created.id, "candidateMemoryId");
      return { action: "WRITE", memory: created };
    }
    if (decision.action === "UPDATE") {
      var target = memories.find(function (m) { return m.id === decision.targetMemoryId; });
      if (!target) {
        var fallback = makeDecision(
          {
            action: "CLARIFY",
            ruleId: "update-target-missing",
            reason: "UPDATE 指定的目标记忆不存在，取消写入以免改错。",
            clarifyQuestion: "找不到要更新的那条记忆，请再说一次对象。",
          },
          candidate && candidate.content
        );
        recordLog(fallback);
        return { action: "CLARIFY", memory: null, decision: fallback };
      }
      if (decision.memoryType === "STATE") {
        var nextState = buildMemoryFromCandidate(candidate, decision, now, memories);
        if (!nextState.id) nextState.id = uid("m");
        nextState.supersedes = target.id;
        nextState.supersedesId = target.id;
        nextState.memoryStatus = "ACTIVE";
        if (S) Object.assign(target, S.markSuperseded(target, nextState.id, now), { id: target.id, status: target.status });
        else {
          target.memoryStatus = "SUPERSEDED";
          target.isCurrent = false;
          target.supersededBy = nextState.id;
          target.updatedAt = now;
        }
        memories.unshift(nextState);
        attachLogMemoryId(decision.id, nextState.id, "candidateMemoryId");
        return { action: "UPDATE", memory: nextState, previousId: target.id };
      }
      if (decision.memoryType === "TASK") {
        target.object = candidate.subject || target.object;
        target.objectValue = candidate.due || candidate.object;
        target.subject = candidate.subject || target.subject;
        target.predicate = candidate.predicate || target.predicate;
        target.taskKey = candidate.taskKey || target.taskKey || canonicalValue(target.subject);
        target.due = candidate.due || dueOf(candidate);
        if(candidate.parserSource==="llm"){
          if(candidate.validUntil) target.validUntil=candidate.validUntil;
          else delete target.validUntil;
          target.source="ai";
        }
        target.content = candidate.content || target.content;
        target.originalText = candidate.content || target.originalText;
        target.tags = candidate.tags && candidate.tags.length ? candidate.tags.slice() : target.tags;
        target.updatedAt = now;
        target.timestamp = now;
        target.writeOrder = nextWriteOrder();
        target.memoryStatus = "ACTIVE";
        target.memoryType = "TASK";
        if (S) Object.assign(target, S.normalizeMemory(target, now), { id: target.id });
        attachLogMemoryId(decision.id, target.id, "targetMemoryId");
        return { action: "UPDATE", memory: target, previousId: target.id };
      }
      // Important PROFILE correction: supersede + write new version.
      var nextProf = buildMemoryFromCandidate(candidate, decision, now, memories);
      if (!nextProf.id) nextProf.id = uid("m");
      nextProf.supersedes = target.id;
      nextProf.supersedesId = target.id;
      if (S) Object.assign(target, S.markSuperseded(target, nextProf.id, now), { id: target.id });
      else {
        target.memoryStatus = "SUPERSEDED";
        target.isCurrent = false;
        target.supersededBy = nextProf.id;
        target.updatedAt = now;
      }
      memories.unshift(nextProf);
      attachLogMemoryId(decision.id, nextProf.id, "candidateMemoryId");
      return { action: "UPDATE", memory: nextProf, previousId: target.id };
    }
    return { action: decision.action, memory: null };
  }

  function applyWritePolicy(input, memories, options) {
    seedWriteSeq(memories);
    var decided = decideMemoryWrite(input, memories, options);
    var results = [];
    if (decided.flow === "delete") {
      var delDecision = decided.decisions[0];
      if (delDecision.action === "DELETE") {
        results.push(
          executeMemoryDecision(delDecision, null, memories, Object.assign({}, options, { targets: decided.targets }))
        );
      } else {
        recordLog(delDecision);
        results.push({ action: delDecision.action, memory: null });
      }
      return {
        flow: "delete",
        decisions: decided.decisions,
        candidates: [],
        results: results,
        primary: delDecision,
      };
    }
    for (var i = 0; i < decided.decisions.length; i++) {
      results.push(executeMemoryDecision(decided.decisions[i], decided.candidates[i] || null, memories, options));
    }
    return {
      flow: decided.flow,
      decisions: decided.decisions,
      candidates: decided.candidates,
      results: results,
      primary: decided.decisions[0] || null,
    };
  }

  // V2.7: validated proposals enter the same policy executor. Plan against a
  // snapshot first; do not partially commit a batch that requires clarification.
  function applyValidatedCandidates(input, candidates, memories, options) {
    var opts = options || {};
    var working = JSON.parse(JSON.stringify(memories));
    var decisions = [], results = [], planned = [];
    var clarify = function(reason) {
      var d = makeDecision({action:"CLARIFY",ruleId:"llm-candidate-guard",reason:reason,
        clarifyQuestion:"我还不能安全确认这次记忆操作，请明确对象和要记录的内容。"},input);
      recordLog(d);
      return {flow:"write-policy",decisions:[d],candidates:[],results:[],primary:d};
    };
    if (!Array.isArray(candidates) || !candidates.length || looksLikeDelete(input) || looksLikeTranslation(input)) return clarify("候选为空或操作需要独立流程。");
    var signatures = {};
    for (var i=0;i<candidates.length;i++) {
      var c=candidates[i];
      // Do not accept caller-supplied actions, IDs or model scores.
      if (!c || c.parserSource!=="llm" || !c.subject || !c.content || !String(input).includes(c.content)) return clarify("记忆候选缺少原文证据。");
      var sig=c.memoryType+"|"+c.subject+"|"+(c.memoryType==="STATE"?"state":c.predicate+"|"+scopeKey(c));
      if (signatures[sig]) return clarify("同轮有重复或冲突的候选。");
      signatures[sig]=true;
      var d=decideOne(c,c.content,working,opts);
      if(c.memoryType==="STATE") {
        var active=findStateTargets(c,working,opts).filter(function(m){return m.memoryStatus==="ACTIVE"||m.isCurrent;});
        if(active.length>1) return clarify("多个当前状态匹配。");
      }
      // The legacy PROFILE rule can update unrelated preferences in the
      // same scope. For LLM candidates only permit explicit correction of
      // a uniquely identified prior value/name; independent preferences coexist.
      if(c.memoryType==="PROFILE" && d.action==="UPDATE") {
        var target=working.find(function(m){return m.id===d.targetMemoryId;});
        var old=target && String(target.objectValue||target.object||"");
        var explicitlyNamed=target && c.predicate==="named" && target.predicate==="named" && target.subject===c.subject && looksLikeCorrection(c.content);
        if(!(target && looksLikeCorrection(c.content) && ((old && c.content.includes(old))||explicitlyNamed))) {
          if(looksLikeCorrection(c.content)) return clarify("未明确指出被替换的旧偏好。");
          d=makeDecision({action:"WRITE",memoryType:c.memoryType,ruleId:"profile-independent-write",reason:"独立偏好不覆盖已有记忆。",userMessage:"好的，我记住了。"},input);
        }
      }
      if(d.action==="CLARIFY") return clarify(d.reason);
      if(d.action==="UPDATE" && !working.some(function(m){return m.id===d.targetMemoryId && m.memoryStatus!=="DELETED";})) return clarify("更新目标不存在。");
      planned.push({decision:d,candidate:c});
    }
    // No asynchronous work occurs between planning and execution.
    for(var j=0;j<planned.length;j++){
      var p=planned[j];
      decisions.push(p.decision);
      results.push(executeMemoryDecision(p.decision,p.candidate,memories,opts));
    }
    return {flow:"write-policy",decisions:decisions,results:results,candidates:candidates,primary:decisions[0]};
  }

  function persistLogs(storage) {
    var store = storage || (typeof localStorage !== "undefined" ? localStorage : null);
    if (!store || typeof store.setItem !== "function") return;
    try {
      store.setItem(LOG_KEY, JSON.stringify(decisionLogs));
    } catch (_err) {}
  }

  function loadLogs(storage) {
    var store = storage || (typeof localStorage !== "undefined" ? localStorage : null);
    if (!store || typeof store.getItem !== "function") {
      decisionLogs = decisionLogs || [];
      return decisionLogs;
    }
    try {
      var raw = store.getItem(LOG_KEY);
      var data = raw ? JSON.parse(raw) : [];
      decisionLogs = Array.isArray(data) ? data : [];
    } catch (_err) {
      decisionLogs = [];
    }
    return decisionLogs;
  }

  function resetLogs() {
    decisionLogs = [];
    writeSeq = 0;
  }

  function getLogs() {
    return decisionLogs.slice();
  }

  var api = {
    POLICY_VERSION: POLICY_VERSION,
    LOG_KEY: LOG_KEY,
    classifyCandidates: classifyCandidates,
    decideMemoryWrite: decideMemoryWrite,
    executeMemoryDecision: executeMemoryDecision,
    executeDelete: executeDelete,
    applyWritePolicy: applyWritePolicy,
    applyValidatedCandidates: applyValidatedCandidates,
    persistLogs: persistLogs,
    loadLogs: loadLogs,
    resetLogs: resetLogs,
    getLogs: getLogs,
    looksLikeDelete: looksLikeDelete,
    looksLikeTranslation: looksLikeTranslation,
  };

  root.MemoryHookWritePolicy = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
