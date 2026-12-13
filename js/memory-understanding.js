/* Shared strict protocol; browser and server both validate untrusted model output. */
(function(root) {
  "use strict";
  const intents = ["CAPTURE","QUERY","UPDATE","DELETE","CLARIFY_RESPONSE","CHAT","MIXED"];
  const types = ["PROFILE","EPISODIC","STATE","TASK"];
  const predicates = ["prefers","prefers_in_scope","named","remembers","notes","happened","location","borrower","holder","scheduled_on","task"];
  const modes = ["CURRENT","HISTORY","EARLIEST","LATEST","EXPIRED"];
  const fields = ["value","location","person","time","content","list"];
  const string = (v,n=300) => typeof v === "string" && v.length <= n && !!v.trim();
  const optional = (v,n) => v === null || v === undefined || string(v,n);
  const only = (obj, keys) => obj && typeof obj === "object" && !Array.isArray(obj) && Object.keys(obj).every(k => keys.includes(k));
  const list = (v,n,fn) => Array.isArray(v) && v.length <= n && v.every(fn);
  function validate(raw, input) {
    if (!only(raw,["schemaVersion","intent","candidates","query","ambiguities"]) || raw.schemaVersion !== "2.7.0" || !intents.includes(raw.intent)) throw Error("invalid-envelope");
    if (!list(raw.candidates,8,c => only(c,["memoryType","subject","predicate","object","scope","temporality","sourceText","certainty","event","dueText","topic"]) &&
      types.includes(c.memoryType) && predicates.includes(c.predicate) && string(c.subject) && string(c.object,1000) &&
      ["LONG_TERM","CURRENT","PAST","FUTURE","TEMPORARY"].includes(c.temporality) &&
      ["EXPLICIT","UNCERTAIN"].includes(c.certainty) && string(c.sourceText,3000) && input.includes(c.sourceText) &&
      optional(c.scope,100) && optional(c.topic,100) && optional(c.dueText,100) &&
      (c.event == null || ["place","move","lend","return","possession_transfer"].includes(c.event)))) throw Error("invalid-candidate");
    if (!list(raw.ambiguities,5,a => string(a,200))) throw Error("invalid-ambiguities");
    const q = raw.query;
    if (q !== null && (!only(q,["memoryTypes","entityDescription","entityAliases","predicate","temporalMode","queryMode","expectedValue","requestedField","timeText"]) ||
      !list(q.memoryTypes,4,t => types.includes(t)) || !q.memoryTypes.length || !optional(q.entityDescription,300) ||
      !list(q.entityAliases,5,a => string(a,100)) || !(q.predicate == null || predicates.includes(q.predicate)) ||
      !modes.includes(q.temporalMode) || !["LOOKUP","LIST","VERIFY"].includes(q.queryMode) ||
      !fields.includes(q.requestedField) || !optional(q.expectedValue,200) || !optional(q.timeText,100) ||
      (q.queryMode === "VERIFY" && !string(q.expectedValue,200)))) throw Error("invalid-query");
    if (["QUERY","MIXED"].includes(raw.intent) !== !!q) throw Error("intent-query-mismatch");
    if (!["CAPTURE","UPDATE","MIXED"].includes(raw.intent) && raw.candidates.length) throw Error("unexpected-candidates");
    return raw;
  }
  const api = {validate,types,intents};
  root.MemoryHookUnderstanding = api;
  if(typeof module !== "undefined") module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
