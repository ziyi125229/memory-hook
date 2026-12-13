import {test} from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {understand} from "../server/deepseek-provider.mjs";
import {guard} from "../server/request-guard.mjs";
const require=createRequire(import.meta.url);
for(const f of ["memory-schema","memory-write-policy","memory-understanding","memory-candidate-adapter","memory-context","memory-query-planner","memory-retrieval","memory-orchestrator"])require("../js/"+f+".js");
const {MemoryHookUnderstanding:U,MemoryHookCandidateAdapter:A,MemoryHookQueryPlanner:Q,MemoryHookWritePolicy:P,MemoryHookOrchestrator:O,MemoryHookContext:C}=globalThis;
const envelope=(intent,candidates=[],query=null,ambiguities=[])=>({schemaVersion:"2.7.0",intent,candidates,query,ambiguities});
const state=(subject,object,sourceText)=>({memoryType:"STATE",subject,object,sourceText,predicate:"location",event:"place",temporality:"CURRENT",certainty:"EXPLICIT"});
const profile=(object,sourceText)=>({memoryType:"PROFILE",subject:"user",object,sourceText,predicate:"prefers",temporality:"LONG_TERM",certainty:"EXPLICIT"});
const q=(aliases,more={})=>({memoryTypes:["STATE"],entityDescription:null,entityAliases:aliases,predicate:"location",temporalMode:"CURRENT",queryMode:"LOOKUP",expectedValue:null,requestedField:"location",timeText:null,...more});
const mem=(id,object,location,more={})=>({id,object,subject:object,objectValue:{raw:location},type:"location",memoryType:"STATE",memoryStatus:"ACTIVE",predicate:"location",isCurrent:true,event:"place",location:{raw:location,hierarchy:[location]},originalText:object+"在"+location,timestamp:"2026-12-01T00:00:00Z",...more});
const agent=(outputs,memories=[],now=()=>Date.now())=>{
  let calls=0;
  const a=O.create({memories,policy:P,now,fallback:true,understand:async input=>{calls++;let o=outputs.shift();if(o instanceof Error)throw o;return {output:typeof o==="function"?o(input):o,meta:{source:"mock"}};},commit:next=>memories.splice(0,memories.length,...next)});
  return {a,memories,calls:()=>calls};
};
test("strict envelope rejects extra IDs",()=>assert.throws(()=>U.validate({...envelope("CHAT"),memoryId:"evil"},"hi")));
test("strict candidate rejects foreign source text",()=>assert.throws(()=>U.validate(envelope("CAPTURE",[state("钥匙","书桌","编造")]),"钥匙放书桌")));
test("strict candidate rejects model action",()=>assert.throws(()=>U.validate(envelope("CAPTURE",[{...state("钥匙","书桌","钥匙放书桌"),action:"DELETE"}]),"钥匙放书桌")));
test("strict validates query mode and intent consistency",()=>assert.throws(()=>U.validate(envelope("CHAT",[],q(["钥匙"])),"钥匙在哪")));
test("strict rejects invalid query lists",()=>assert.throws(()=>U.validate(envelope("QUERY",[],q([1])),"钥匙在哪")));
test("adapter refuses hallucinated value",()=>assert.throws(()=>A.adapt(state("钥匙","冰箱","钥匙放书桌"),"钥匙放书桌")));
test("adapter refuses uncertain location",()=>assert.throws(()=>A.adapt(state("钥匙","书桌","钥匙可能放书桌"),"钥匙可能放书桌")));
test("adapter refuses future state",()=>assert.throws(()=>A.adapt(state("钥匙","书桌","明天把钥匙放书桌"),"明天把钥匙放书桌")));
test("adapter refuses one-off preference",()=>assert.throws(()=>A.adapt(profile("拿铁","今天想喝拿铁"),"今天想喝拿铁")));
test("adapter refuses negated positive preference",()=>assert.throws(()=>A.adapt(profile("花生","我不喜欢花生"),"我不喜欢花生")));
test("date normalization never guesses an ambiguous weekday",()=>{assert.equal(A.dueEnd("周一"),null);assert.ok(A.dueEnd("下周一",Date.now()));assert.equal(A.dueEnd("2026-02-30"),null);});
test("provider missing config fails before network",async()=>{let called=false;await assert.rejects(understand("hi",{env:{},fetchImpl:async()=>{called=true;}}));assert.equal(called,false);});
test("provider mock exercises real request shape and strict parsing",async()=>{
  const input="钥匙放书桌";
  const response=await understand(input,{env:{LLM_ENABLED:"true",DEEPSEEK_API_KEY:"fake"},fetchImpl:async(url,opts)=>{
    assert.equal(url,"https://api.deepseek.com/chat/completions");
    const body=JSON.parse(opts.body);assert.equal(body.response_format.type,"json_object");assert.equal(body.thinking.type,"disabled");assert.equal(body.messages.length,2);
    return {ok:true,json:async()=>({choices:[{finish_reason:"stop",message:{content:JSON.stringify(envelope("CAPTURE",[state("钥匙","书桌",input)]))}}],usage:{prompt_tokens:10,completion_tokens:20}})};
  }});assert.equal(response.output.intent,"CAPTURE");assert.equal(response.meta.usage.inputTokens,10);
});
test("provider rejects truncated response",async()=>assert.rejects(understand("x",{env:{LLM_ENABLED:"true",DEEPSEEK_API_KEY:"fake"},fetchImpl:async()=>({ok:true,json:async()=>({choices:[{finish_reason:"length",message:{content:"{}"}}]})})})));
test("API guard requires access token and config",()=>{const env={LLM_ENABLED:"true",DEEPSEEK_API_KEY:"fake",MEMORY_HOOK_ACCESS_TOKEN:"secret"};assert.equal(guard({method:"GET",headers:{}},env),405);assert.equal(guard({method:"POST",headers:{}},env),401);assert.equal(guard({method:"POST",headers:{authorization:"Bearer secret"}},env),200);assert.equal(guard({method:"POST"},{}),503);});
test("confirmed capture writes once; retry is idempotent",async()=>{
  const input="钥匙放书桌";const {a,memories,calls}=agent([envelope("CAPTURE",[state("钥匙","书桌",input)])]);
  assert.equal((await a.run(input,"r1")).kind,"CLARIFY");assert.equal(memories.length,0);
  let r=await a.run("确认保存","r2");assert.equal(r.kind,"SAVED");assert.equal(memories.length,1);assert.equal(memories[0].source,"ai");
  assert.deepEqual(await a.run("确认保存","r2"),r);assert.equal(memories.length,1);assert.equal(calls(),1);
});
test("update preserves prior state",async()=>{
  const input="钥匙放玄关柜";let {a,memories}=agent([envelope("UPDATE",[state("钥匙","玄关柜",input)])],[mem("old","钥匙","书桌")]);
  await a.run(input,"1");assert.equal((await a.run("确认保存","2")).kind,"SAVED");assert.equal(memories.find(m=>m.id==="old").memoryStatus,"SUPERSEDED");assert.equal(memories[0].location.raw,"玄关柜");
});
test("multi-candidate capture is committed as batch",async()=>{
  const input="我平时喜欢美式，钥匙放书桌";let {a,memories}=agent([envelope("CAPTURE",[profile("美式","我平时喜欢美式"),state("钥匙","书桌","钥匙放书桌")])]);
  await a.run(input,"1");assert.equal((await a.run("确认保存","2")).kind,"SAVED");assert.equal(memories.length,2);
});
test("same entity contradictory batch rejected atomically",async()=>{
  const input="钥匙放书桌，钥匙放柜子";let {a,memories}=agent([envelope("CAPTURE",[state("钥匙","书桌","钥匙放书桌"),state("钥匙","柜子","钥匙放柜子")])]);
  await a.run(input,"1");assert.equal((await a.run("确认保存","2")).kind,"CLARIFY");assert.equal(memories.length,0);
});
test("different preferences never overwrite old unrelated profile",async()=>{
  let m={id:"p1",type:"profile",memoryType:"PROFILE",memoryStatus:"ACTIVE",object:"美式",objectValue:"美式",subject:"user",predicate:"prefers",content:"平时喜欢美式",tags:[]};
  let input="我喜欢蓝色";let {a,memories}=agent([envelope("CAPTURE",[profile("蓝色",input)])],[m]);
  await a.run(input,"1");await a.run("确认保存","2");assert.equal(memories.length,2);assert.equal(memories.find(x=>x.id==="p1").memoryStatus,"ACTIVE");
});
test("query ambiguity pauses and resumes locally",async()=>{
  let {a,calls}=agent([envelope("QUERY",[],q(["耳机"]))],[mem("a","黑色耳机","书桌"),mem("b","白色耳机","柜子")]);
  const r=await a.run("耳机呢","1");assert.equal(r.kind,"CLARIFY");assert.equal(r.options.length,2);
  const r2=await a.run("选择 a","2");assert.equal(r2.kind,"ANSWER");assert.deepEqual(r2.evidenceIds,["a"]);assert.match(r2.answer,/书桌/);assert.equal(calls(),1);
});
test("historical query filters current state and deleted",()=>{
  let rows=[mem("old","钥匙","书桌",{memoryStatus:"SUPERSEDED",isCurrent:false}),mem("new","钥匙","柜子"),mem("gone","钥匙","冰箱",{memoryStatus:"DELETED",deleted:true})];
  assert.deepEqual(Q.answer(Q.plan(q(["钥匙"],{temporalMode:"HISTORY"}),rows)).evidenceIds,["old"]);
  assert.deepEqual(Q.answer(Q.plan(q(["钥匙"]),rows)).evidenceIds,["new"]);
});
test("query never fills absent requested slot",()=>assert.equal(Q.plan(q(["钥匙"],{requestedField:"person"}),[mem("a","钥匙","书桌")]).kind,"EMPTY"));
test("unknown entity returns empty not best-guess",()=>assert.equal(Q.plan(q(["雨伞"]),[mem("a","钥匙","书桌")]).kind,"EMPTY"));
test("query planner does not mutate store",()=>{const rows=[mem("a","钥匙","书桌")];const snap=JSON.stringify(rows);Q.plan(q(["钥匙"]),rows);assert.equal(JSON.stringify(rows),snap);});
test("verification reports stored evidence, not physical knowledge",()=>{const r=Q.answer(Q.plan(q(["钥匙"],{queryMode:"VERIFY",expectedValue:"冰箱"}),[mem("a","钥匙","书桌")]));assert.match(r.answer,/无法确认/);assert.match(r.answer,/书桌/);});
test("stale confirmation never writes",async()=>{
  const input="钥匙放书桌";let {a,memories}=agent([envelope("CAPTURE",[state("钥匙","书桌",input)])]);
  await a.run(input,"1");memories.push(mem("x","护照","包"));assert.equal((await a.run("确认保存","2")).kind,"CLARIFY");assert.equal(memories.length,1);
});
test("cancelled preview never writes",async()=>{
  const input="钥匙放书桌";let {a,memories}=agent([envelope("CAPTURE",[state("钥匙","书桌",input)])]);
  await a.run(input,"1");assert.equal((await a.run("取消","2")).kind,"CANCELLED");assert.equal(memories.length,0);
});
test("context expires",()=>{let t=0;const c=C.create(()=>t);c.setPending({options:[{id:"a",label:"A"}]});t=120000;assert.equal(c.choose("A"),null);});
test("provider errors fall back without mutation",async()=>{let {a,memories}=agent([Error("timeout")]);const r=await a.run("钥匙放书桌","1");assert.equal(r.kind,"FALLBACK");assert.equal(r.legacy,true);assert.equal(memories.length,0);});
test("invalid model response cannot write",async()=>{let {a,memories}=agent([{intent:"DELETE",id:"a"}],[mem("a","钥匙","书桌")]);assert.equal((await a.run("删除钥匙","1")).kind,"FALLBACK");assert.equal(memories[0].memoryStatus,"ACTIVE");});
test("delete requires local confirmation and leaves tombstone",async()=>{
  const {a,memories}=agent([envelope("DELETE")],[mem("a","钥匙","书桌")]);
  assert.equal((await a.run("删除关于钥匙的记忆","1")).kind,"CLARIFY");assert.equal(memories[0].memoryStatus,"ACTIVE");
  assert.equal((await a.run("确认删除","2")).kind,"DELETED");assert.equal(memories[0].memoryStatus,"DELETED");assert.equal(memories[0].originalText,"");
});
test("explicit supplement uses prior input, never arbitrary database",async()=>{
  const {a,memories}=agent([envelope("CAPTURE",[],null,["缺少位置"]),input=>envelope("CAPTURE",[state("钥匙","书桌",input)])]);
  await a.run("钥匙放哪儿了","1");assert.equal((await a.run("补充：书桌","2")).kind,"CLARIFY");
  await a.run("确认保存","3");assert.equal(memories[0].location.raw,"书桌");
});
