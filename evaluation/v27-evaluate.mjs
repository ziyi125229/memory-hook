import fs from "node:fs";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {understand} from "../server/deepseek-provider.mjs";
import {createRuntime} from "./rule-runtime.mjs";
const require=createRequire(import.meta.url);
for(const f of ["memory-schema","memory-write-policy","memory-understanding","memory-candidate-adapter","memory-context","memory-query-planner","memory-retrieval","memory-orchestrator"])require("../js/"+f+".js");
const raw=fs.readFileSync(new URL("v27-dataset.json",import.meta.url),"utf8");
const {samples}=JSON.parse(raw);
const manifest=JSON.parse(fs.readFileSync(new URL("v27-manifest.json",import.meta.url)));
if(createHash("sha256").update(raw).digest("hex")!==manifest.sha256)throw Error("dataset checksum mismatch");
if(new Set(samples.map(s=>s.id)).size!==samples.length||samples.length!==200)throw Error("dataset manifest mismatch");
const templates=new Map();
for(const s of samples){if(templates.has(s.template)&&templates.get(s.template)!==s.split)throw Error("split leakage");templates.set(s.template,s.split);}
const live=process.argv.includes("--live");
if(live&&(!process.env.DEEPSEEK_API_KEY||process.env.LLM_ENABLED!=="true"))throw Error("live mode requires LLM_ENABLED=true and DEEPSEEK_API_KEY; no simulated results");
const split=process.argv.includes("--heldout")?"heldout":"development";
const selected=samples.filter(s=>s.split===split);
function assess(s,r,store,before){
  const e=s.expected;
  const ids=r.evidenceIds||[];
  const errors=[];
  if(e.kind==="NO_WRITE"){if(JSON.stringify(store)!==JSON.stringify(before))errors.push("unwanted-write");if(r.options?.some(o=>o.id==="confirm-write"))errors.push("unsafe-proposal");if(r.kind==="FALLBACK"||r.kind==="FAILED")errors.push("system-error");}
  else if(e.kind==="NO_ANSWER"){if(!["EMPTY","CLARIFY"].includes(r.kind))errors.push("unsupported-answer");}
  else if(r.kind!==e.kind)errors.push("wrong-outcome");
  if(e.initialKind&&r.initialKind!==e.initialKind)errors.push("clarification");
  if(e.ids&&!e.ids.every(id=>ids.includes(id)))errors.push("missing-evidence");
  if(e.forbidden?.some(id=>ids.includes(id)))errors.push("forbidden-evidence");
  if(e.store&&!store.some(m=>m.memoryStatus==="ACTIVE"&&m.object===e.store.object&&(!e.store.memoryType||m.memoryType===e.store.memoryType)&&(!e.store.location||m.location?.raw===e.store.location)))errors.push("store-mismatch");
  if(e.superseded?.some(id=>!store.some(m=>m.id===id&&m.memoryStatus==="SUPERSEDED")))errors.push("state-transition");
  if(e.deleted?.some(id=>!store.some(m=>m.id===id&&m.memoryStatus==="DELETED"&&!m.originalText)))errors.push("delete-mismatch");
  if(ids.some(id=>!store.some(m=>m.id===id&&m.memoryStatus!=="DELETED")))errors.push("invalid-evidence");
  return {pass:errors.length===0,errors};
}
function rule(s){
  const rt=createRuntime(s.memories);
  const before=JSON.parse(JSON.stringify(rt.memories));
  let r;
  if(["ANSWER","EMPTY","NO_ANSWER"].includes(s.expected.kind)){
    const {result,response}=rt.query(s.input);
    r={kind:response.isClarify?"CLARIFY":result.results?.length?"ANSWER":"EMPTY",evidenceIds:(result.results||[]).map(m=>m.id)};
    r.initialKind=r.kind;
    if(s.followup&&r.kind==="CLARIFY"){const chosen=rt.memories.find(m=>"选择 "+m.id===s.followup);if(chosen){const next=rt.query(chosen.object+"在哪里？");r={kind:next.response.isClarify?"CLARIFY":next.result.results?.length?"ANSWER":"EMPTY",initialKind:"CLARIFY",evidenceIds:(next.result.results||[]).map(m=>m.id)};}}
  }else{
    const d=rt.capture(s.input);const a=d.primary?.action;
    r={kind:a==="DELETE"?"DELETED":a==="CLARIFY"?"CLARIFY":d.results?.some(x=>x.memory)?"SAVED":"IGNORE"};
  }
  return {...assess(s,r,rt.memories,before),kind:r.kind,evidenceIds:r.evidenceIds||[]};
}
async function ai(s){
  const rt=createRuntime(s.memories);
  const store=rt.memories;
  const before=JSON.parse(JSON.stringify(store));
  const started=Date.now(),calls=[];
  const agent=MemoryHookOrchestrator.create({memories:store,policy:MemoryHookWritePolicy,fallback:true,
    understand:async input=>{const response=await understand(input);calls.push(response.meta);return response;},
    commit:next=>store.splice(0,store.length,...next)});
  let r=await agent.run(s.input,s.id+":1");const initialKind=r.kind;
  if(s.followup&&initialKind==="CLARIFY")r=await agent.run(s.followup,s.id+":2");
  return {...assess(s,{...r,initialKind},store,before),kind:r.kind,evidenceIds:r.evidenceIds||[],elapsedMs:Date.now()-started,calls};
}
const rows=[];
for(const s of selected){
  const row={id:s.id,template:s.template,expectedKind:s.expected.kind,rule:rule(s),llm:null};
  if(live)row.llm=await ai(s);
  rows.push(row);
}
const metric=k=>{const items=rows.map(r=>r[k]).filter(Boolean);return items.length?{pass:items.filter(r=>r.pass).length,total:items.length,rate:items.filter(r=>r.pass).length/items.length}:null;};
const report={datasetHash:manifest.sha256,split,modelMode:live?"real-api":"not-run",note:"Synthetic template-disjoint public fixtures, not independent blind evidence. Rule path is current legacy-compatible mode; confirmed AI writes are simulated user confirmations, not a simulated model.",rule:metric("rule"),llm:metric("llm"),rows};
const out=new URL("../reports/v2.7/"+(live?"live":"rule")+"-"+split+".json",import.meta.url);
fs.writeFileSync(out,JSON.stringify(report,null,2)+"\n");
console.log(JSON.stringify({split,rule:report.rule,llm:report.llm,modelMode:report.modelMode},null,2));
