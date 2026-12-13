(function(root){
  "use strict";
  const norm = s=>String(s||"").trim().toLowerCase().replace(/\s/g,"");
  const value = m=>typeof m.objectValue==="string"?m.objectValue:String(m.object||"");
  const entity = m=>m.memoryType==="STATE"?m.object:m.subject;
  const text = m=>[m.subject,m.object,value(m),m.content,m.originalText,...(m.tags||[])].join(" ");
  const place = m=>typeof m.location==="string"?m.location:m.location?.raw||m.location?.hierarchy?.join("")||"";
  const alive = m=>m && !m.deleted && m.memoryStatus!=="DELETED" && !m.uncertain;
  const status = (m,now)=>m.memoryType==="TASK"&&m.validUntil&&Date.parse(m.validUntil)<now?"EXPIRED":m.memoryStatus||"ACTIVE";
  const timestamp = m=>Date.parse(m.timestamp||m.createdAt)||0;
  const specific = s=>norm(s).length>=2 && !/^(我|东西|物品|任务|事情|偏好|事件|记忆|user|那个|这个|什么)$/.test(norm(s));
  function timeRange(raw,now){
    if(!raw) return null;
    let d=new Date(now); d.setHours(0,0,0,0);
    let start=new Date(d),end=new Date(d);
    if(/^今天$/.test(raw)) end.setDate(end.getDate()+1);
    else if(/^昨天$/.test(raw)){start.setDate(start.getDate()-1);}
    else if(/^本周$|^这周$|^上周$/.test(raw)){
      start.setDate(start.getDate()-(start.getDay()+6)%7-(raw==="上周"?7:0));end=new Date(start);end.setDate(end.getDate()+7);
    }else if(/^\d{4}-\d{2}-\d{2}$/.test(raw)){
      start=new Date(raw+"T00:00:00");end=new Date(start);end.setDate(end.getDate()+1);
      if(!Number.isFinite(+start)||start.getFullYear()+"-"+String(start.getMonth()+1).padStart(2,"0")+"-"+String(start.getDate()).padStart(2,"0")!==raw)return false;
    }else return false;
    return [+start,+end];
  }
  function plan(q,memories,{now=Date.now(),selectedId=null}={}){
    const range=timeRange(q.timeText,now);
    if(range===false)return {kind:"CLARIFY",question:"请明确要查询的日期或时间范围。",options:[]};
    let pool=memories.filter(m=>alive(m)&&q.memoryTypes.includes(m.memoryType));
    const historical=["HISTORY","EARLIEST"].includes(q.temporalMode);
    pool=pool.filter(m=>{
      const s=status(m,now);
      return q.temporalMode==="EXPIRED"?s==="EXPIRED":historical?(s==="SUPERSEDED"|| (m.memoryType==="EPISODIC"&&s==="ACTIVE")):s==="ACTIVE" && !(m.memoryType==="STATE"&&m.isCurrent===false);
    });
    if(range)pool=pool.filter(m=>{
      const t=m.memoryType==="TASK"?(m.validUntil?Date.parse(m.validUntil):NaN):timestamp(m);
      return t>=range[0]&&t<range[1];
    });
    if(q.predicate)pool=pool.filter(m=>m.predicate===q.predicate);
    const aliases=[q.entityDescription,...q.entityAliases].filter(specific).map(norm);
    if(selectedId){
      const selected=pool.find(m=>m.id===selectedId);
      if(!selected)return {kind:"EMPTY",reason:"selection-stale",rows:[]};
      pool=pool.filter(m=>norm(entity(m))===norm(entity(selected))&&m.memoryType===selected.memoryType);
    }else if(aliases.length){
      pool=pool.map(m=>{
        let fields=m.memoryType==="STATE"?[entity(m)]:m.memoryType==="TASK"?[entity(m),m.taskKey]:[entity(m),value(m),text(m)];
        const score=Math.max(0,...aliases.flatMap(a=>fields.map(f=>norm(f)===a?3:norm(f).includes(a)?2:0)));
        return {m,score};
      }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).map(x=>x.m);
    }else if(q.queryMode!=="LIST")return {kind:"CLARIFY",question:"你指的是哪一条记忆？",options:[]};
    // Never select a random current item when the query identifies a group.
    if(q.queryMode!=="LIST"){
      const grouped=new Map();
      pool.forEach(m=>{
        const key=m.memoryType+"|"+norm(m.memoryType==="PROFILE"?value(m):entity(m)||m.id);
        if(!grouped.has(key))grouped.set(key,m);
      });
      if(grouped.size>1)return {kind:"CLARIFY",question:"我找到了多条可能的记忆，你指的是哪一条？",options:[...grouped.values()].slice(0,8).map(m=>({id:m.id,label:String(entity(m)==="user"?value(m):entity(m)||m.content).slice(0,100)}))};
    }
    const hasField = m=>q.requestedField==="location"?!!place(m):q.requestedField==="person"?!!m.person:
      q.requestedField==="time"?!!(m.memoryType==="TASK"?m.due:m.memoryType==="EPISODIC"?m.eventTime:false):
      q.requestedField==="value"?!!value(m):!!(m.content||m.object);
    pool=pool.filter(hasField);
    pool.sort((a,b)=>q.temporalMode==="EARLIEST"?timestamp(a)-timestamp(b):timestamp(b)-timestamp(a));
    if(q.queryMode!=="LIST")pool=pool.slice(0,1);else pool=pool.slice(0,8);
    return {kind:pool.length?"ANSWER":"EMPTY",rows:pool,query:q};
  }
  // Deterministic grounded answer: all facts are copied from validated records.
  // VERIFY reports last recorded value rather than claiming physical-world certainty.
  function answer(result){
    if(result.kind!=="ANSWER")return {answer:result.question||"我目前没有找到符合条件的记忆。",evidenceIds:[]};
    const q=result.query;
    const detail=m=>{
      const name=entity(m)==="user"?"":entity(m)||"";
      if(m.memoryType==="STATE"){
        return name+"："+(place(m)||m.person||value(m));
      }
      if(m.memoryType==="TASK")return name+(m.due?"（"+m.due+"）":"");
      return m.content||value(m);
    };
    const prefix=q.temporalMode==="HISTORY"||q.temporalMode==="EARLIEST"?"历史记录：":q.temporalMode==="EXPIRED"?"已过期记录：":"根据已保存的记忆：";
    let answerText=prefix+result.rows.map(detail).join("；")+"。";
    if(q.queryMode==="VERIFY"){
      const r=result.rows[0];
      const v=q.requestedField==="location"?place(r):q.requestedField==="person"?r.person:value(r);
      answerText+=(norm(v)===norm(q.expectedValue)?"与询问的记录值一致。":"无法确认询问的值；以上是已记录的信息。");
    }
    return {answer:answerText,evidenceIds:result.rows.map(m=>m.id)};
  }
  root.MemoryHookQueryPlanner={plan,answer,timeRange};
  if(typeof module!=="undefined")module.exports={plan,answer,timeRange};
})(typeof globalThis!=="undefined"?globalThis:this);
