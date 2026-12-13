/**
 * Memory Hook V2 — Memory Schema + legacy adapter
 *
 * Design:
 * - Do NOT replace V1 fields (`type`, `status`, `source`, `event`, `object`,
 *   `location`, `person`, `timestamp`, `isCurrent`, `supersededBy`, ...).
 * - Layer V2 fields alongside them so localStorage `memory-hook-v16` stays readable.
 * - `toUnifiedView()` exposes the V2 Memory interface for policy / docs / tests.
 *
 * Field mapping (V1 → V2):
 *   type (location|lending|possession|general)  → kept; memoryType is PROFILE|EPISODIC|STATE|TASK
 *   status (stored|lent|with_person)            → kept; memoryStatus is ACTIVE|SUPERSEDED|EXPIRED|DELETED
 *   source ("rule"|"ai")                        → kept; memorySource is { kind, conversationId?, messageId? }
 *   timestamp                                   → createdAt / updatedAt
 *   supersededBy / supersedes                   → memoryStatus SUPERSEDED + supersedesId
 *
 * confidence is a rule score clamped to [0, 1]. It is NOT a calibrated probability.
 */
(function (root) {
  "use strict";

  var POLICY_VERSION = "2.1.0";
  var MEMORY_TYPES = ["PROFILE", "EPISODIC", "STATE", "TASK"];
  var MEMORY_STATUSES = ["ACTIVE", "SUPERSEDED", "EXPIRED", "DELETED"];
  var SOURCE_KINDS = ["USER_EXPLICIT", "USER_INFERRED", "SYSTEM"];
  var LEGACY_DOMAIN_TYPES = ["location", "lending", "possession", "general", "profile", "task", "episode"];
  var STATE_EVENTS = ["place", "move", "lend", "return", "possession_transfer"];

  function nowIso(now) {
    if (now) {
      var d = new Date(now);
      if (!isNaN(d.getTime())) return d.toISOString();
    }
    return new Date().toISOString();
  }

  function isValidIso(value) {
    if (!value || typeof value !== "string") return false;
    var d = new Date(value);
    return !isNaN(d.getTime());
  }

  function uid(prefix) {
    var p = prefix || "m";
    return p + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  }

  function fingerprintId(row) {
    var fp = [
      row.memoryType || "",
      row.type || "",
      row.object || "",
      row.subject || "",
      row.event || "",
      row.originalText || "",
      row.content || "",
      row.timestamp || "",
      row.person || "",
      JSON.stringify(row.location || null),
    ].join("\u001f");
    if (!fp.replace(/\u001f/g, "")) return uid("m");
    var h = 2166136261;
    for (var i = 0; i < fp.length; i++) {
      h ^= fp.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return "m_fp_" + (h >>> 0).toString(16);
  }

  function cloneJson(value) {
    if (value == null || typeof value !== "object") return value;
    try {
      return JSON.parse(JSON.stringify(value));
    } catch (_err) {
      return value;
    }
  }

  function applyTombstoneFields(out, now) {
    var t = nowIso(now);
    out.memoryStatus = "DELETED";
    out.deleted = true;
    out.deletedAt = out.deletedAt || t;
    out.updatedAt = t;
    out.isCurrent = false;
    out.content = "";
    out.originalText = "";
    out.subject = "";
    out.predicate = "";
    out.object = "";
    out.objectValue = null;
    out.tags = [];
    delete out.due;
    delete out.taskKey;
    delete out.validFrom;
    delete out.validUntil;
    out.location = null;
    out.person = null;
    out.event = null;
    out.status = null;
    out.supersededBy = null;
    out.supersedes = null;
    out.supersedesId = undefined;
    out.uncertain = false;
    out.confidence = 0;
    return out;
  }

  /**
   * Clamp to [0, 1]. This is a heuristic score, not a calibrated probability.
   */
  function clampConfidence(value, fallback) {
    var n = Number(value);
    if (!isFinite(n)) n = fallback == null ? 0.3 : Number(fallback);
    if (n < 0) return 0;
    if (n > 1) return 1;
    return n;
  }

  function asArray(value) {
    if (Array.isArray(value)) return value.filter(function (x) { return typeof x === "string" && x; });
    if (typeof value === "string" && value) return [value];
    return [];
  }

  function inferMemoryType(row) {
    if (row && MEMORY_TYPES.indexOf(row.memoryType) >= 0) return row.memoryType;
    if (row && MEMORY_TYPES.indexOf(row.type) >= 0) return row.type;
    var domain = row && row.type;
    if (domain === "profile") return "PROFILE";
    if (domain === "task") return "TASK";
    if (domain === "episode") return "EPISODIC";
    if (domain === "location" || domain === "lending" || domain === "possession") return "STATE";
    if (row && STATE_EVENTS.indexOf(row.event) >= 0) return "STATE";
    return "EPISODIC";
  }

  function inferMemoryStatus(row) {
    if (row && MEMORY_STATUSES.indexOf(row.memoryStatus) >= 0) return row.memoryStatus;
    if (row && MEMORY_STATUSES.indexOf(row.lifecycleStatus) >= 0) return row.lifecycleStatus;
    if (row && row.deleted === true) return "DELETED";
    if (row && (row.supersededBy || row.isCurrent === false) && STATE_EVENTS.indexOf(row.event) >= 0) {
      return row.isCurrent ? "ACTIVE" : "SUPERSEDED";
    }
    return "ACTIVE";
  }

  function inferSourceKind(row) {
    if (row && row.memorySource && SOURCE_KINDS.indexOf(row.memorySource.kind) >= 0) {
      return row.memorySource.kind;
    }
    if (row && SOURCE_KINDS.indexOf(row.sourceKind) >= 0) return row.sourceKind;
    if (row && row.source === "ai") return "USER_INFERRED";
    if (row && row.source === "system") return "SYSTEM";
    return "USER_EXPLICIT";
  }

  function inferPredicate(row, memoryType) {
    if (row && typeof row.predicate === "string" && row.predicate) return row.predicate;
    if (row && row.event === "lend") return "borrower";
    if (row && row.event === "possession_transfer") return "holder";
    if (row && (row.event === "place" || row.event === "move" || row.event === "return")) return "location";
    if (memoryType === "PROFILE") return row && row.predicate ? row.predicate : "prefers";
    if (memoryType === "TASK") return "task";
    if (memoryType === "EPISODIC") return "happened";
    return "notes";
  }

  function inferSubject(row, memoryType) {
    if (row && typeof row.subject === "string" && row.subject) return row.subject;
    if (memoryType === "PROFILE" || memoryType === "TASK") {
      return row && row.object ? String(row.object) : "user";
    }
    return row && row.object ? String(row.object) : "user";
  }

  function inferObjectValue(row) {
    if (row && row.objectValue !== undefined && row.objectValue !== null) return row.objectValue;
    if (row && row.location) return row.location;
    if (row && row.person) return row.person;
    if (row && row.object) return row.object;
    return null;
  }

  function inferContent(row) {
    if (row && typeof row.content === "string" && row.content) return row.content;
    if (row && row.originalText) return String(row.originalText);
    return "";
  }

  function isDeleted(memory) {
    return !!(memory && (memory.memoryStatus === "DELETED" || memory.deleted === true));
  }

  function isActive(memory) {
    return !!(memory && memory.memoryStatus === "ACTIVE" && !isDeleted(memory));
  }

  /**
   * Fill V2 defaults on a V1 or partial record. Never drops unknown / legacy fields.
   * Safe to run on every load.
   */
  function normalizeMemory(raw, now) {
    var row = raw && typeof raw === "object" ? raw : {};
    var stamp = isValidIso(row.timestamp) ? row.timestamp : nowIso(now);
    var createdAt = isValidIso(row.createdAt) ? row.createdAt : stamp;
    var updatedAt = isValidIso(row.updatedAt) ? row.updatedAt : createdAt;
    var memoryType = inferMemoryType(row);
    var memoryStatus = inferMemoryStatus(row);
    var validFrom = isValidIso(row.validFrom) ? row.validFrom : undefined;
    var validUntil = isValidIso(row.validUntil) ? row.validUntil : undefined;

    if (memoryStatus === "DELETED") {
      var tomb = Object.assign({}, row);
      tomb.id = row.id || fingerprintId(row);
      tomb.memoryType = MEMORY_TYPES.indexOf(row.memoryType) >= 0 ? row.memoryType : memoryType;
      tomb.type = "general";
      tomb.createdAt = createdAt;
      tomb.memorySource = { kind: "SYSTEM" };
      tomb.source = "system";
      applyTombstoneFields(tomb, now);
      tomb.createdAt = createdAt;
      return tomb;
    }

    if (memoryType === "TASK" && validUntil && new Date(validUntil).getTime() < Date.now() && memoryStatus === "ACTIVE") {
      memoryStatus = "EXPIRED";
    }

    var memorySource = row.memorySource && typeof row.memorySource === "object"
      ? {
          kind: inferSourceKind(row),
          conversationId: row.memorySource.conversationId,
          messageId: row.memorySource.messageId,
        }
      : { kind: inferSourceKind(row) };

    var out = Object.assign({}, row);
    out.id = row.id || fingerprintId(row);
    out.type = LEGACY_DOMAIN_TYPES.indexOf(row.type) >= 0 || (row.type && MEMORY_TYPES.indexOf(row.type) < 0)
      ? (row.type || (memoryType === "STATE" ? "location" : "general"))
      : (row.type === "PROFILE" ? "profile" : row.type === "TASK" ? "task" : row.type === "EPISODIC" ? "episode" : row.type === "STATE" ? "location" : (row.type || "general"));
    out.memoryType = memoryType;
    out.memoryStatus = memoryStatus;
    out.subject = inferSubject(row, memoryType);
    out.predicate = inferPredicate(row, memoryType);
    out.objectValue = inferObjectValue(row);
    out.content = inferContent(row);
    out.memorySource = memorySource;
    out.confidence = clampConfidence(row.confidence, row.uncertain ? 0.2 : 0.9);
    out.createdAt = createdAt;
    out.updatedAt = updatedAt;
    out.timestamp = isValidIso(row.timestamp) ? row.timestamp : createdAt;
    out.tags = asArray(row.tags);
    out.originalText = row.originalText != null ? String(row.originalText) : out.content;
    if (validFrom) out.validFrom = validFrom;
    else delete out.validFrom;
    if (validUntil) out.validUntil = validUntil;
    else delete out.validUntil;
    if (row.supersedesId) out.supersedesId = row.supersedesId;
    else if (row.supersedes) out.supersedesId = row.supersedes;
    if (row.uncertain == null) out.uncertain = out.confidence < 0.75;
    if (row.isCurrent == null) out.isCurrent = memoryStatus === "ACTIVE" && memoryType === "STATE";
    if (row.supersededBy === undefined) out.supersededBy = row.supersededBy || null;
    if (row.supersedes === undefined) out.supersedes = row.supersedes || null;
    if (row.source == null) out.source = memorySource.kind === "USER_INFERRED" ? "ai" : "rule";
    return out;
  }

  function markDeleted(memory, now) {
    var src = memory && typeof memory === "object" ? memory : {};
    var tomb = {
      id: src.id || fingerprintId(src),
      memoryType: MEMORY_TYPES.indexOf(src.memoryType) >= 0 ? src.memoryType : inferMemoryType(src),
      type: "general",
      createdAt: isValidIso(src.createdAt) ? src.createdAt : nowIso(now),
      memorySource: { kind: "SYSTEM" },
      source: "system",
    };
    applyTombstoneFields(tomb, now);
    return tomb;
  }

  function markSuperseded(memory, nextId, now) {
    var row = normalizeMemory(memory, now);
    row.memoryStatus = "SUPERSEDED";
    row.isCurrent = false;
    row.supersededBy = nextId || row.supersededBy;
    row.updatedAt = nowIso(now);
    return row;
  }

  /**
   * Adapter: V1+V2 storage record → documented V2 Memory interface.
   * Legacy fields remain on the stored object; this is a read-only view.
   */
  function toUnifiedView(memory) {
    var row = normalizeMemory(memory);
    return {
      id: row.id,
      type: row.memoryType,
      subject: row.subject,
      predicate: row.predicate,
      object: cloneJson(row.objectValue),
      content: row.content,
      source: cloneJson(row.memorySource),
      confidence: row.confidence,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      validFrom: row.validFrom,
      validUntil: row.validUntil,
      status: row.memoryStatus,
      supersedesId: row.supersedesId,
      tags: (row.tags || []).slice(),
      legacy: {
        type: row.type,
        object: row.object,
        location: cloneJson(row.location),
        person: row.person,
        event: row.event,
        status: row.status,
        timestamp: row.timestamp,
        isCurrent: row.isCurrent,
      },
    };
  }

  function normalizeStore(list, now) {
    if (!Array.isArray(list)) return [];
    return list.map(function (row) {
      try {
        return normalizeMemory(row, now);
      } catch (_err) {
        return normalizeMemory({ type: "general", originalText: "", uncertain: true, confidence: 0 }, now);
      }
    });
  }

  var api = {
    POLICY_VERSION: POLICY_VERSION,
    MEMORY_TYPES: MEMORY_TYPES,
    MEMORY_STATUSES: MEMORY_STATUSES,
    SOURCE_KINDS: SOURCE_KINDS,
    STATE_EVENTS: STATE_EVENTS,
    nowIso: nowIso,
    uid: uid,
    isValidIso: isValidIso,
    clampConfidence: clampConfidence,
    inferMemoryType: inferMemoryType,
    isDeleted: isDeleted,
    isActive: isActive,
    normalizeMemory: normalizeMemory,
    normalizeStore: normalizeStore,
    markDeleted: markDeleted,
    markSuperseded: markSuperseded,
    toUnifiedView: toUnifiedView,
  };

  root.MemoryHookSchema = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
