import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
const require = createRequire(import.meta.url);
const ui = require("../js/memory-ui.js");
const row = (id, type, extra = {}) => ({id, memoryType:type, memoryStatus:"ACTIVE", object:id, subject:id, timestamp:"2026-12-11T08:00:00Z", ...extra});
const first = row("old","STATE",{subject:"护照",object:"护照",location:{hierarchy:["卧室","抽屉"]},memoryStatus:"SUPERSEDED",supersededBy:"new"});
const latest = row("new","STATE",{subject:"护照",object:"护照",location:{hierarchy:["书房","桌子"]},supersedesId:"old",timestamp:"2026-12-12T08:00:00Z"});
const profile = row("pref","PROFILE",{subject:"user",objectValue:"美式",content:"平时喝美式",predicate:"prefers"});
const gone = row("gone","STATE",{memoryStatus:"DELETED",deleted:true,object:"敏感旧内容",content:"敏感旧内容"});
const task = row("task","TASK",{subject:"提交报告",due:"明天",validUntil:"2020-01-01T00:00:00Z"});
const all=[first,latest,profile,gone,task];
test("management view filters current effective memory",()=>assert.deepEqual(ui.visibleRows(all,{lifecycle:"ACTIVE"}).map(m=>m.id),["new","pref"]));
test("library filters lifecycle and category",()=>assert.deepEqual(ui.visibleRows(all,{category:"STATE",lifecycle:"SUPERSEDED"}).map(m=>m.id),["old"]));
test("search finds evidence or structured location",()=>assert.deepEqual(ui.visibleRows(all,{search:"桌子"}).map(m=>m.id),["new"]));
test("deleted raw content is never searchable or displayed",()=>{assert.equal(ui.visibleRows(all,{search:"敏感旧内容"}).length,0);assert.equal(ui.value(gone),"原始内容已清除");assert.equal(ui.title(gone),"已删除记忆")});
test("expired task not counted current",()=>assert.equal(ui.status(task),"EXPIRED"));
test("history follows explicit version links, not unrelated same-subject rows",()=>{const independent=row("other","STATE",{subject:"护照"});assert.deepEqual(ui.relatedVersions([...all,independent],"old").map(m=>m.id),["new","old"])});
test("deleted version is omitted from timeline",()=>assert.deepEqual(ui.relatedVersions([{...first,deleted:true},latest],"new").map(m=>m.id),["new"]));
test("sort is independent and does not mutate original store",()=>{const before=JSON.stringify(all);assert.equal(ui.visibleRows(all,{sort:"old"}).at(-1).id,"new");assert.equal(JSON.stringify(all),before)});
test("four categories render meaningful values",()=>{assert.equal(ui.title(profile),"长期偏好");assert.equal(ui.value(profile),"美式");assert.equal(ui.value(task),"明天");assert.equal(ui.value(latest),"书房 · 桌子");assert.equal(ui.value(row("trip","EPISODIC",{content:"去过冰岛"})),"去过冰岛")});
test("escaping untrusted content prevents markup injection",()=>assert.equal(ui.esc('<img src=x onerror="alert(1)"> &\''),'&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp;&#39;'));
test("template preserves unique IDs and links local presentation files",()=>{
  const h=fs.readFileSync(new URL("../memory-plugin-demo.html",import.meta.url),"utf8").split("<script>")[0];
  const ids=[...h.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
  for(const id of ["memory","llmMode","llmAccess","thread","memoryGrid","detailDialog","settingsDialog","memorySearch"])assert.ok(ids.includes(id));
  assert.match(h,/href="\.\/memory-ui\.css"/);assert.match(h,/src="\.\/js\/memory-ui\.js"/);
});
function initMock(rows=all) {
  const elements={};const handlers={};
  const get=id=>elements[id] ||= {id,innerHTML:"",textContent:"",value:"",hidden:false,open:false,checked:false,dataset:{},classList:{toggle(){}},addEventListener(name,fn){handlers[id+":"+name]=fn},setAttribute(){},showModal(){this.open=true},close(){this.open=false},focus(){},setSelectionRange(){}};
  globalThis.document={getElementById:get,querySelectorAll:()=>[],addEventListener(){}};
  globalThis.window={scrollTo(){}};
  get("statusFilter").value="ALL";get("sortFilter").value="recent";
  const input=get("memory"),form={requestSubmit(){}};
  ui.init({memories:()=>rows,input,form,rerender(){},clearPending(){},showToast(){},deleteById(){throw Error("should not mutate in presentation tests")}});
  return {get,handlers};
}
test("UI initializes management mode with real cards, not mock examples",()=>{
  const {get}=initMock();
  assert.match(get("memoryGrid").innerHTML,/护照/);assert.match(get("memoryGrid").innerHTML,/美式/);assert.doesNotMatch(get("memoryGrid").innerHTML,/敏感旧内容/);
  assert.equal(get("statCount").textContent,2);assert.equal(get("memorySpace").hidden,true);
  assert.equal(get("modeText").textContent,"基础模式");
});
test("AI preview presents pending candidate and contextual comparison without mutation",()=>{
  initMock();
  const html=ui.llmResponse({kind:"CLARIFY",answer:"请核对",options:[{id:"confirm-write",label:"确认保存"}]}, {kind:"WRITE",input:"护照放书架",candidates:[{memoryType:"STATE",subject:"护照",object:"书架",content:"护照放书架"}]}, "护照放书架");
  assert.match(html,/拟记录内容/);assert.match(html,/现有相关记忆/);assert.match(html,/选择 confirm-write/);assert.match(html,/尚未写入/);assert.match(html,/修改原文/);assert.match(html,/取消/);
  assert.equal(all.length,5);
});
test("evidence cards only reveal nondeleted records; original content escaped",()=>{
  initMock([...all,row("safe","EPISODIC",{originalText:"<script>alert(1)</script>"})]);
  const html=ui.llmResponse({kind:"ANSWER",answer:"结果",evidenceIds:["gone","safe"]},null,"查询");
  assert.doesNotMatch(html,/敏感旧内容|data-memory-id="gone"|<script>/);assert.match(html,/&lt;script&gt;/);assert.match(html,/data-memory-id="safe"/);
});
test("AI fallback is explicit and never fabricates connection status",()=>{
  const {get}=initMock();get("llmMode").checked=true;get("llmAccess").value="test-only-token";
  ui.modeChanged();assert.equal(get("modeText").textContent,"AI · 待验证");
  const html=ui.llmResponse({kind:"FALLBACK",answer:"未执行",legacy:true},null,"我的护照在哪");
  assert.match(html,/使用基础模式重新提交/);assert.match(html,/本次未写入/);assert.doesNotMatch(html,/test-only-token/);assert.equal(get("modeText").textContent,"AI · 连接异常");
});
